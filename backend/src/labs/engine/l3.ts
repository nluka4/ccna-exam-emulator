import { isSerial, isVirtual } from './interfaces';
import { formatIp, formatIp6, ip, lengthToMask, maskLength, network6, networkOf, parsePrefix6, prefixText, splitPrefix, wildcardMatch } from './ip';
import { broadcastDomain, computeL2, End, key, L2, linkUp } from './l2';
import { DeviceState, isIos, LabState, OspfCfg } from './types';

export interface NextHop { address?: string; port: string }
export interface Route { prefix: string; source: 'C' | 'L' | 'S' | 'O' | 'O IA' | 'O E2'; distance: number; metric: number; hops: NextHop[] }
export interface OspfInterface { device: string; port: string; process: string; area: number; address: string; mask: string; priority: number; cost: number; hello: number; dead: number; network: 'BROADCAST' | 'POINT_TO_POINT' | 'LOOPBACK'; passive: boolean }
export interface OspfNeighbor { local: OspfInterface; remote: OspfInterface; state: 'FULL' | '2WAY'; role: string }
export interface Net {
  l2: L2;
  rib: Record<string, Route[]>;
  rib6: Record<string, Route[]>;
  ospf: OspfInterface[];
  neighbors: OspfNeighbor[];
}

export function addressOf(device: DeviceState, port: string): { address: string; mask: string } | null {
  if (isIos(device)) return device.config.interfaces[port]?.ip ?? null;
  if (device.runtime.lease) return device.runtime.lease;
  return device.host?.address && device.host.mask ? { address: device.host.address, mask: device.host.mask } : null;
}

export function l3Up(state: LabState, l2: L2, device: DeviceState, port: string): boolean {
  if (!isIos(device)) return linkUp(state, device.id, port);
  const cfg = device.config.interfaces[port];
  if (!cfg || cfg.shutdown) return false;
  if (port.startsWith('Loopback')) return true;
  const svi = /^Vlan(\d+)$/.exec(port);
  if (svi) {
    const vlan = Number(svi[1]);
    return Boolean(device.config.vlans[String(vlan)]) && l2.links.some((link) => [link.a, link.b].some((end) => {
      if (end.device !== device.id) return false;
      const oper = l2.oper.get(key(end.device, end.port));
      return oper && (oper.trunk ? oper.allowed === null || oper.allowed.has(vlan) : oper.access === vlan);
    }));
  }
  if (port.startsWith('Port-channel')) return l2.links.some((link) => [link.a, link.b].some((end) => end.device === device.id && end.port === port));
  return linkUp(state, device.id, port);
}

export function l3Ports(device: DeviceState, state: LabState): string[] {
  if (isIos(device)) return Object.keys(device.config.interfaces).filter((port) => device.config.interfaces[port]!.ip || device.config.interfaces[port]!.ip6);
  const link = state.links.find((item) => item.a.device === device.id || item.b.device === device.id);
  return link ? [link.a.device === device.id ? link.a.port : link.b.port] : [];
}

export function interfaceCost(device: DeviceState, port: string): number {
  const cfg = device.config.interfaces[port] ?? {};
  if (cfg.ospfCost) return cfg.ospfCost;
  const kbps = cfg.bandwidth ?? (isSerial(port) ? 1544 : port.startsWith('Loopback') ? 100000 : 100000);
  return Math.max(1, Math.floor(100000 / kbps));
}

export function isPassive(ospf: OspfCfg, port: string): boolean {
  return ospf.passiveDefault ? !ospf.active?.includes(port) : Boolean(ospf.passive?.includes(port));
}

function ospfInterfaces(state: LabState, l2: L2): OspfInterface[] {
  const result: OspfInterface[] = [];
  for (const device of Object.values(state.devices)) {
    if (device.kind !== 'router') continue;
    for (const [process, ospf] of Object.entries(device.config.ospf)) {
      if (!device.runtime.ospfRid[process]) continue;
      const statements = [...ospf.networks].sort((a, b) => ip(a.wildcard) - ip(b.wildcard));
      for (const [port, cfg] of Object.entries(device.config.interfaces)) {
        if (!cfg.ip || !l3Up(state, l2, device, port)) continue;
        const statement = statements.find((item) => wildcardMatch(ip(cfg.ip!.address), ip(item.address), ip(item.wildcard)));
        const area = cfg.ospf && String(cfg.ospf.process) === process ? cfg.ospf.area : cfg.ospf ? undefined : statement?.area;
        if (area === undefined) continue;
        const hello = cfg.ospfHello ?? 10;
        result.push({
          device: device.id, port, process, area, address: cfg.ip.address, mask: cfg.ip.mask, priority: cfg.ospfPriority ?? 1,
          cost: interfaceCost(device, port), hello, dead: cfg.ospfDead ?? hello * 4,
          network: port.startsWith('Loopback') ? 'LOOPBACK' : isSerial(port) ? 'POINT_TO_POINT' : 'BROADCAST', passive: isPassive(ospf, port),
        });
      }
    }
  }
  return result;
}

const ridOf = (state: LabState, item: OspfInterface) => state.devices[item.device]!.runtime.ospfRid[item.process]!;

function compatible(state: LabState, a: OspfInterface, b: OspfInterface): boolean {
  return a.area === b.area && a.hello === b.hello && a.dead === b.dead && a.network === b.network && !a.passive && !b.passive
    && prefixText(a.address, a.mask) === prefixText(b.address, b.mask) && a.address !== b.address && ridOf(state, a) !== ridOf(state, b);
}

function peersOf(state: LabState, l2: L2, all: OspfInterface[], self: OspfInterface): OspfInterface[] {
  if (self.network === 'LOOPBACK' || self.passive) return [];
  const domain = broadcastDomain(state, l2, self.device, self.port);
  return all.filter((item) => domain.some((end) => end.device === item.device && end.port === item.port) && compatible(state, self, item));
}

/**
 * Updates DR/BDR roles after a change. A DR or BDR keeps its role while it stays on the
 * segment, whatever joins later; only a vacancy triggers an election (RFC 2328 9.4).
 */
export function settleOspf(state: LabState): void {
  for (const device of Object.values(state.devices)) {
    if (device.kind !== 'router') continue;
    for (const process of Object.keys(device.runtime.ospfRid)) if (!device.config.ospf[process]) delete device.runtime.ospfRid[process];
    for (const process of Object.keys(device.config.ospf)) if (!device.runtime.ospfRid[process]) {
      const rid = chooseRouterId(state, device, process);
      if (rid) device.runtime.ospfRid[process] = rid;
    }
  }
  const l2 = computeL2(state);
  const all = ospfInterfaces(state, l2);
  const active = new Set(all.filter((item) => item.network === 'BROADCAST' && !item.passive).map((item) => key(item.device, item.port)));
  for (const device of Object.values(state.devices)) for (const port of Object.keys(device.runtime.ospfRole)) if (!active.has(key(device.id, port))) delete device.runtime.ospfRole[port];
  const done = new Set<string>();
  const rank = (a: OspfInterface, b: OspfInterface) => b.priority - a.priority || ip(ridOf(state, b)) - ip(ridOf(state, a));
  for (const item of all) {
    if (!active.has(key(item.device, item.port)) || done.has(key(item.device, item.port))) continue;
    const members = [item, ...peersOf(state, l2, all, item)];
    members.forEach((member) => done.add(key(member.device, member.port)));
    const role = (member: OspfInterface) => state.devices[member.device]!.runtime.ospfRole[member.port];
    const eligible = members.filter((member) => member.priority > 0).sort(rank);
    let dr = eligible.find((member) => role(member) === 'DR');
    let bdr = eligible.find((member) => role(member) === 'BDR' && member !== dr);
    if (!dr && bdr) { dr = bdr; bdr = undefined; }
    dr ??= eligible[0];
    bdr ??= eligible.find((member) => member !== dr);
    for (const member of members) state.devices[member.device]!.runtime.ospfRole[member.port] = member === dr ? 'DR' : member === bdr ? 'BDR' : 'DROTHER';
  }
}

export function chooseRouterId(state: LabState, device: DeviceState, process: string): string | null {
  const configured = device.config.ospf[process]?.routerId;
  if (configured) return configured;
  const highest = (ports: string[]) => ports.map((port) => device.config.interfaces[port]!.ip!.address).sort((a, b) => ip(b) - ip(a))[0] ?? null;
  const withAddress = Object.keys(device.config.interfaces).filter((port) => device.config.interfaces[port]!.ip && !device.config.interfaces[port]!.shutdown);
  return highest(withAddress.filter((port) => port.startsWith('Loopback'))) ?? highest(withAddress.filter((port) => isVirtual(port) || linkUp(state, device.id, port)));
}

export function computeNet(state: LabState): Net {
  const l2 = computeL2(state);
  const ospf = ospfInterfaces(state, l2);
  const neighbors: OspfNeighbor[] = [];
  for (const local of ospf) {
    for (const remote of peersOf(state, l2, ospf, local)) {
      const mine = state.devices[local.device]!.runtime.ospfRole[local.port];
      const theirs = state.devices[remote.device]!.runtime.ospfRole[remote.port];
      if (local.network === 'BROADCAST') {
        neighbors.push({ local, remote, role: theirs ?? 'DROTHER', state: mine === 'DROTHER' && theirs === 'DROTHER' ? '2WAY' : 'FULL' });
      } else neighbors.push({ local, remote, role: '-', state: 'FULL' });
    }
  }
  const rib: Net['rib'] = {};
  const rib6: Net['rib6'] = {};
  for (const device of Object.values(state.devices)) {
    rib[device.id] = connectedRoutes(state, l2, device);
    rib6[device.id] = routes6(state, l2, device);
  }
  // Statics resolved over connected routes first: default origination depends on them.
  for (const device of Object.values(state.devices)) addStatics(device, rib[device.id]!);
  const learned = ospfRoutes(state, ospf, neighbors, rib);
  for (const device of Object.values(state.devices)) {
    const table = rib[device.id]!;
    for (const route of learned[device.id] ?? []) {
      const existing = table.findIndex((item) => item.prefix === route.prefix);
      if (existing < 0) table.push(route);
      else if (table[existing]!.distance > route.distance) table[existing] = route;
    }
    addStatics(device, table);
    table.sort((a, b) => { const x = splitPrefix(a.prefix); const y = splitPrefix(b.prefix); return x.network - y.network || x.length - y.length; });
  }
  return { l2, rib, rib6, ospf, neighbors };
}

function connectedRoutes(state: LabState, l2: L2, device: DeviceState): Route[] {
  const routes: Route[] = [];
  for (const port of l3Ports(device, state)) {
    const address = addressOf(device, port);
    if (!address || !l3Up(state, l2, device, port)) continue;
    const prefix = prefixText(address.address, address.mask);
    routes.push({ prefix, source: 'C', distance: 0, metric: 0, hops: [{ port }] });
    if (isIos(device) && !prefix.endsWith('/32')) routes.push({ prefix: `${address.address}/32`, source: 'L', distance: 0, metric: 0, hops: [{ port }] });
  }
  if (!isIos(device)) {
    const gateway = device.runtime.lease?.gateway ?? device.host?.gateway;
    const connected = routes[0];
    if (gateway && connected) routes.push({ prefix: '0.0.0.0/0', source: 'S', distance: 1, metric: 0, hops: [{ address: gateway, port: connected.hops[0]!.port }] });
  } else if (device.kind === 'switch' && device.config.defaultGateway && routes[0]) {
    routes.push({ prefix: '0.0.0.0/0', source: 'S', distance: 1, metric: 0, hops: [{ address: device.config.defaultGateway, port: routes[0].hops[0]!.port }] });
  }
  return routes;
}

export function lookup(table: Route[], address: number, skipDefault = false): Route | null {
  let best: Route | null = null;
  let bestLength = -1;
  for (const route of table) {
    const { network, length } = splitPrefix(route.prefix);
    if (length > bestLength && !(skipDefault && length === 0) && networkOf(address, length) === network) { best = route; bestLength = length; }
  }
  return best;
}

function addStatics(device: DeviceState, table: Route[]): void {
  if (!isIos(device)) return;
  const usable = new Map<string, { distance: number; hops: NextHop[] }>();
  for (const route of device.config.routes) {
    const distance = route.distance ?? 1;
    let hop: NextHop | null = null;
    if (route.exitInterface) {
      if (table.some((item) => item.source === 'C' && item.hops[0]!.port === route.exitInterface)) hop = { port: route.exitInterface, ...(route.nextHop ? { address: route.nextHop } : {}) };
    } else if (route.nextHop) {
      const via = lookup(table.filter((item) => item.prefix !== route.prefix), ip(route.nextHop), true);
      if (via && via.source !== 'L') hop = { address: via.source === 'C' ? route.nextHop : via.hops[0]!.address ?? route.nextHop, port: via.hops[0]!.port };
    }
    if (!hop) continue;
    const current = usable.get(route.prefix);
    if (!current || distance < current.distance) usable.set(route.prefix, { distance, hops: [hop] });
    else if (distance === current.distance && !current.hops.some((item) => item.port === hop!.port && item.address === hop!.address)) current.hops.push(hop);
  }
  for (const [prefix, route] of usable) {
    const index = table.findIndex((item) => item.prefix === prefix);
    const entry: Route = { prefix, source: 'S', distance: route.distance, metric: 0, hops: route.hops };
    if (index < 0) table.push(entry);
    else if (table[index]!.source === 'S' || table[index]!.distance > route.distance) { if (table[index]!.source !== 'C') table[index] = entry; }
  }
}

interface Path { cost: number; hops: NextHop[] }

function ospfRoutes(state: LabState, interfaces: OspfInterface[], neighbors: OspfNeighbor[], rib: Record<string, Route[]>): Record<string, Route[]> {
  const routers = [...new Set(interfaces.map((item) => item.device))];
  const areas = [...new Set(interfaces.map((item) => item.area))];
  // Routers on a broadcast segment only exchange routes when a DR exists.
  const usable = neighbors.filter((item) => item.local.network !== 'BROADCAST' || [item.local, item.remote].some((end) => ['DR', 'BDR'].includes(state.devices[end.device]!.runtime.ospfRole[end.port] ?? ''))
    || neighbors.some((other) => other.local === item.local && other.role === 'DR'));
  const paths: Record<string, Record<string, Path>> = {};
  const merge = (current: Path | undefined, offer: Path): Path => !current || offer.cost < current.cost ? offer
    : offer.cost > current.cost ? current : { cost: current.cost, hops: [...current.hops, ...offer.hops.filter((hop) => !current.hops.some((item) => item.port === hop.port && item.address === hop.address))] };
  for (const area of areas) for (const source of routers) {
    if (!interfaces.some((item) => item.device === source && item.area === area)) continue;
    const distance: Record<string, Path> = { [source]: { cost: 0, hops: [] } };
    const pending = new Set([source]);
    const settled = new Set<string>();
    while (pending.size > 0) {
      const node = [...pending].sort((a, b) => distance[a]!.cost - distance[b]!.cost)[0]!;
      pending.delete(node);
      settled.add(node);
      for (const link of usable) {
        if (link.local.device !== node || link.local.area !== area || settled.has(link.remote.device)) continue;
        const hops = node === source ? [{ address: link.remote.address, port: link.local.port }] : distance[node]!.hops;
        distance[link.remote.device] = merge(distance[link.remote.device], { cost: distance[node]!.cost + link.local.cost, hops });
        pending.add(link.remote.device);
      }
    }
    paths[`${area}|${source}`] = distance;
  }
  const prefixOf = (item: OspfInterface) => item.network === 'LOOPBACK' ? `${item.address}/32` : prefixText(item.address, item.mask);
  type Table = Map<string, Path & { inter: boolean }>;
  const intra = (area: number, router: string): Map<string, Path> => {
    const table = new Map<string, Path>();
    for (const [target, path] of Object.entries(paths[`${area}|${router}`] ?? {})) {
      for (const item of interfaces) if (item.device === target && item.area === area) table.set(prefixOf(item), merge(table.get(prefixOf(item)), { cost: path.cost + item.cost, hops: path.hops }));
    }
    return table;
  };
  const areasOf = (router: string) => new Set(interfaces.filter((item) => item.device === router).map((item) => item.area));
  const borders = routers.filter((router) => areasOf(router).has(0) && areasOf(router).size > 1);
  const tables: Record<string, Table> = Object.fromEntries(routers.map((router) => {
    const table: Table = new Map();
    for (const area of areasOf(router)) for (const [prefix, path] of intra(area, router)) {
      const existing = table.get(prefix);
      if (!existing || path.cost < existing.cost) table.set(prefix, { ...path, inter: false });
    }
    return [router, table];
  }));
  const learn = (router: string, border: string, area: number, prefix: string, cost: number) => {
    const path = paths[`${area}|${router}`]?.[border];
    if (!path || router === border) return;
    const table = tables[router]!;
    const existing = table.get(prefix);
    if (existing && !existing.inter) return;
    table.set(prefix, { ...merge(existing, { cost: path.cost + cost, hops: path.hops }), inter: true });
  };
  // Backbone first (summaries of the other areas), then each area learns from its border routers.
  for (const border of borders) for (const area of areasOf(border)) if (area !== 0) for (const [prefix, path] of intra(area, border)) for (const router of routers) if (areasOf(router).has(0)) learn(router, border, 0, prefix, path.cost);
  for (const border of borders) for (const area of areasOf(border)) if (area !== 0) for (const [prefix, path] of [...tables[border]!]) {
    if (!path.inter && intra(area, border).has(prefix)) continue;
    for (const router of routers) if (areasOf(router).has(area) && !areasOf(router).has(0)) learn(router, border, area, prefix, path.cost);
  }
  const result: Record<string, Route[]> = {};
  for (const router of routers) {
    const own = new Set((rib[router] ?? []).filter((route) => route.source === 'C' || route.source === 'L').map((route) => route.prefix));
    result[router] = [...tables[router]!].filter(([prefix, path]) => !own.has(prefix) && path.hops.length > 0)
      .map(([prefix, path]) => ({ prefix, source: path.inter ? 'O IA' as const : 'O' as const, distance: 110, metric: path.cost, hops: path.hops }));
    // Type 5 default: reachable through any path to the originating router (its area or a border router).
    for (const origin of routers) {
      if (origin === router) continue;
      const originates = Object.values(state.devices[origin]!.config.ospf).some((ospf) => ospf.defaultOriginate === 'always'
        || (ospf.defaultOriginate && rib[origin]!.some((route) => route.prefix === '0.0.0.0/0')));
      if (!originates) continue;
      const reach = (from: string, to: string): Path | undefined => [...areasOf(from)].map((area) => paths[`${area}|${from}`]?.[to]).filter((path): path is Path => Boolean(path)).sort((a, b) => a.cost - b.cost)[0];
      const viaBorder = (from: string): Path | undefined => borders.map((border) => {
        const first = reach(from, border);
        const second = reach(border, origin) ?? borders.map((other) => reach(border, other) && reach(other, origin)).find(Boolean);
        return first && first.hops.length > 0 && second ? { cost: first.cost + second.cost, hops: first.hops } : undefined;
      }).filter((path): path is Path => Boolean(path)).sort((a, b) => a.cost - b.cost)[0];
      const path = reach(router, origin) ?? viaBorder(router);
      if (path && path.hops.length > 0) result[router]!.push({ prefix: '0.0.0.0/0', source: 'O E2', distance: 110, metric: 1, hops: path.hops });
    }
  }
  return result;
}

/** IPv6 addresses of an interface: configured ones plus the EUI-64 link-local address. */
export function addresses6(device: DeviceState, port: string): Array<{ address: bigint; length: number; linkLocal: boolean }> {
  const texts = isIos(device) ? device.config.interfaces[port]?.ip6 ?? [] : device.host?.address6 ? [device.host.address6] : [];
  const list = texts.flatMap((text) => { const parsed = parsePrefix6(text); return parsed ? [{ ...parsed, linkLocal: (parsed.address >> 118n) === 0x3fan }] : []; });
  if (list.length > 0 && !list.some((item) => item.linkLocal)) list.push({ address: linkLocalOf(device, port), length: 10, linkLocal: true });
  return list;
}

export function macOf(device: DeviceState, port: string): string {
  const index = Object.keys(device.config.interfaces).indexOf(port) + 1;
  const value = (BigInt(`0x${device.mac.replace(/\./g, '')}`) + BigInt(Math.max(0, index))).toString(16).padStart(12, '0');
  return `${value.slice(0, 4)}.${value.slice(4, 8)}.${value.slice(8)}`;
}

function linkLocalOf(device: DeviceState, port: string): bigint {
  const mac = BigInt(`0x${macOf(device, port).replace(/\./g, '')}`) ^ (2n << 40n);
  return (0xfe80n << 112n) + ((mac >> 24n) << 40n) + (0xfffen << 24n) + (mac & 0xffffffn);
}

function routes6(state: LabState, l2: L2, device: DeviceState): Route[] {
  const table: Route[] = [];
  for (const port of l3Ports(device, state)) {
    if (!l3Up(state, l2, device, port)) continue;
    for (const item of addresses6(device, port)) {
      if (item.linkLocal) continue;
      table.push({ prefix: `${formatIp6(network6(item.address, item.length))}/${item.length}`, source: 'C', distance: 0, metric: 0, hops: [{ port }] });
      if (item.length < 128) table.push({ prefix: `${formatIp6(item.address)}/128`, source: 'L', distance: 0, metric: 0, hops: [{ port }] });
    }
  }
  if (!isIos(device)) {
    if (device.host?.gateway6 && table[0]) table.push({ prefix: '::/0', source: 'S', distance: 1, metric: 0, hops: [{ address: device.host.gateway6, port: table[0].hops[0]!.port }] });
    return table;
  }
  for (const route of [...device.config.routes6].sort((a, b) => (a.distance ?? 1) - (b.distance ?? 1))) {
    if (table.some((item) => item.prefix === route.prefix)) continue;
    const via = route.exitInterface
      ? table.find((item) => item.source === 'C' && item.hops[0]!.port === route.exitInterface)
      : lookup6(table.filter((item) => item.prefix !== '::/0'), parsePrefix6(`${route.nextHop}/128`)!.address);
    if (!via || via.source === 'L') continue;
    table.push({ prefix: route.prefix, source: 'S', distance: route.distance ?? 1, metric: 0, hops: [{ ...(route.nextHop ? { address: via.source === 'C' ? route.nextHop : via.hops[0]!.address } : {}), port: via.hops[0]!.port }] });
  }
  return table;
}

export function lookup6(table: Route[], address: bigint): Route | null {
  let best: Route | null = null;
  let bestLength = -1;
  for (const route of table) {
    const parsed = parsePrefix6(route.prefix)!;
    if (parsed.length > bestLength && network6(address, parsed.length) === parsed.address) { best = route; bestLength = parsed.length; }
  }
  return best;
}

export function ownerOf(state: LabState, net: Net, address: string): End | null {
  for (const device of Object.values(state.devices)) for (const port of l3Ports(device, state)) if (addressOf(device, port)?.address === address && l3Up(state, net.l2, device, port)) return { device: device.id, port };
  return null;
}

export function maskText(prefix: string): string { return formatIp(lengthToMask(splitPrefix(prefix).length)); }
export const maskBits = (mask: string) => maskLength(mask) ?? 32;
