import { formatIp, ip, network6, networkOf, parseIp, parseIp6, parsePrefix6, prefixContains, prefixText, wildcardMatch } from './ip';
import { broadcastDomain, End } from './l2';
import { addresses6, addressOf, computeNet, l3Ports, l3Up, lookup, lookup6, maskBits, Net } from './l3';
import { Acl, AclEntry, DeviceState, isIos, LabState, Lease, PortMatch } from './types';

/** Hop-by-hop packet forwarding over the derived network: routing, ACLs, NAT and services. */
export interface Packet { protocol: 'icmp' | 'tcp' | 'udp'; source: string; destination: string; sourcePort: number; destinationPort: number; icmp?: 'echo' | 'echo-reply'; established?: boolean }
export interface Delivery { ok: boolean; reason: 'delivered' | 'no-route' | 'unreachable' | 'filtered' | 'loop' | 'down'; at: string; path: string[]; packet: Packet }

function portMatches(match: PortMatch | undefined, port: number): boolean {
  if (!match) return true;
  switch (match.operator) {
    case 'eq': return port === match.from;
    case 'neq': return port !== match.from;
    case 'gt': return port > match.from;
    case 'lt': return port < match.from;
    default: return port >= match.from && port <= (match.to ?? match.from);
  }
}

export function entryMatches(entry: AclEntry, packet: Packet): boolean {
  if (entry.protocol !== 'ip' && entry.protocol !== packet.protocol) return false;
  if (!wildcardMatch(ip(packet.source), ip(entry.source.address), ip(entry.source.wildcard))) return false;
  if (entry.destination && !wildcardMatch(ip(packet.destination), ip(entry.destination.address), ip(entry.destination.wildcard))) return false;
  if (!portMatches(entry.sourcePort, packet.sourcePort) || !portMatches(entry.destinationPort, packet.destinationPort)) return false;
  if (entry.icmpType && entry.icmpType !== packet.icmp) return false;
  return !entry.established || Boolean(packet.established);
}

export function aclPermits(acl: Acl | undefined, packet: Packet): boolean {
  if (!acl || acl.entries.length === 0) return true;
  return acl.entries.find((entry) => entryMatches(entry, packet))?.action === 'permit';
}

function filtered(device: DeviceState, port: string, direction: 'aclIn' | 'aclOut', packet: Packet): boolean {
  if (!isIos(device)) return false;
  const id = device.config.interfaces[port]?.[direction];
  return Boolean(id) && !aclPermits(device.config.acls[id!], packet);
}

function translateOut(device: DeviceState, packet: Packet, ingress: string, egress: string): Packet {
  const cfg = device.config;
  if (cfg.interfaces[ingress]?.nat !== 'inside' || cfg.interfaces[egress]?.nat !== 'outside') return packet;
  const record = (insideGlobal: string, port: number) => {
    const entry = { protocol: packet.protocol, insideGlobal: `${insideGlobal}:${port}`, insideLocal: `${packet.source}:${packet.sourcePort}`, outside: `${packet.destination}:${packet.icmp ? packet.sourcePort : packet.destinationPort}` };
    if (!device.runtime.natTranslations.some((item) => item.insideGlobal === entry.insideGlobal && item.insideLocal === entry.insideLocal && item.outside === entry.outside && item.protocol === entry.protocol)) device.runtime.natTranslations.push(entry);
    return { ...packet, source: insideGlobal, sourcePort: port };
  };
  const fixed = cfg.natStatic.find((item) => item.local === packet.source);
  if (fixed) return record(fixed.global, packet.sourcePort);
  for (const rule of cfg.natDynamic) {
    const acl = cfg.acls[rule.acl];
    if (!acl || !aclPermits(acl, packet)) continue;
    let global = rule.interface ? cfg.interfaces[rule.interface]?.ip?.address : undefined;
    const pool = rule.pool ? cfg.natPools[rule.pool] : undefined;
    if (pool) {
      const used = new Map(device.runtime.natTranslations.map((item) => [item.insideGlobal.split(':')[0]!, item.insideLocal.split(':')[0]!]));
      for (let value = ip(pool.start); value <= ip(pool.end) && !global; value += 1) if (rule.overload || !used.has(formatIp(value)) || used.get(formatIp(value)) === packet.source) global = formatIp(value);
    }
    if (!global) continue;
    let port = packet.sourcePort;
    while (rule.overload && device.runtime.natTranslations.some((item) => item.protocol === packet.protocol && item.insideGlobal === `${global}:${port}` && item.insideLocal !== `${packet.source}:${packet.sourcePort}`)) port += 1;
    return record(global, port);
  }
  return packet;
}

function translateIn(device: DeviceState, packet: Packet, ingress: string): Packet {
  if (device.config.interfaces[ingress]?.nat !== 'outside') return packet;
  const fixed = device.config.natStatic.find((item) => item.global === packet.destination);
  if (fixed) return { ...packet, destination: fixed.local };
  const port = packet.icmp ? packet.sourcePort : packet.destinationPort;
  const entry = device.runtime.natTranslations.find((item) => item.protocol === packet.protocol && item.insideGlobal === `${packet.destination}:${port}`);
  if (!entry) return packet;
  const [address, original] = entry.insideLocal.split(':');
  return { ...packet, destination: address!, ...(packet.icmp ? { sourcePort: Number(original) } : { destinationPort: Number(original) }) };
}

function owns(state: LabState, net: Net, device: DeviceState, address: string): boolean {
  return l3Ports(device, state).some((port) => addressOf(device, port)?.address === address && l3Up(state, net.l2, device, port));
}

function neighbour(state: LabState, net: Net, device: string, port: string, address: string, proxyFor?: string): End | null {
  const domain = broadcastDomain(state, net.l2, device, port);
  const direct = domain.find((end) => addressOf(state.devices[end.device]!, end.port)?.address === address && l3Up(state, net.l2, state.devices[end.device]!, end.port));
  if (direct) return direct;
  // A router answers for the inside global addresses it translates.
  const translator = domain.find((end) => { const cfg = state.devices[end.device]!.config; return cfg.interfaces[end.port]?.nat === 'outside' && (cfg.natStatic.some((item) => item.global === address) || Object.values(cfg.natPools).some((pool) => ip(address) >= ip(pool.start) && ip(address) <= ip(pool.end))); });
  if (translator) return translator;
  if (!proxyFor) return null;
  // Exit-interface routes rely on proxy ARP (Ethernet) or on the single peer (serial).
  return domain.find((end) => {
    const other = state.devices[end.device]!;
    if (other.kind !== 'router') return false;
    const route = lookup(net.rib[other.id]!, ip(proxyFor));
    return Boolean(route) && route!.hops[0]!.port !== end.port;
  }) ?? null;
}

export function send(state: LabState, net: Net, from: string, packet: Packet): Delivery {
  let current = state.devices[from]!;
  let ingress: string | null = null;
  let live = packet;
  const path: string[] = [];
  for (let ttl = 0; ttl < 32; ttl += 1) {
    if (owns(state, net, current, live.destination)) return { ok: true, reason: 'delivered', at: current.id, path, packet: live };
    if (ingress && (!isIos(current) || (current.kind === 'switch' && !current.platform.islCapable))) return { ok: false, reason: 'unreachable', at: current.id, path, packet: live };
    const route = lookup(net.rib[current.id]!, ip(live.destination));
    if (!route) return { ok: false, reason: net.rib[current.id]!.length === 0 ? 'down' : 'no-route', at: current.id, path, packet: live };
    const hop = route.hops[0]!;
    if (ingress) live = translateOut(current, live, ingress, hop.port);
    if (ingress && filtered(current, hop.port, 'aclOut', live)) return { ok: false, reason: 'filtered', at: current.id, path, packet: live };
    const next = neighbour(state, net, current.id, hop.port, hop.address ?? live.destination, hop.address ? undefined : live.destination);
    if (!next) return { ok: false, reason: 'unreachable', at: current.id, path, packet: live };
    current = state.devices[next.device]!;
    ingress = next.port;
    path.push(addressOf(current, next.port)?.address ?? live.destination);
    if (filtered(current, next.port, 'aclIn', live)) return { ok: false, reason: 'filtered', at: current.id, path, packet: live };
    if (isIos(current)) live = translateIn(current, live, next.port);
  }
  return { ok: false, reason: 'loop', at: current.id, path, packet: live };
}

export function sourceAddress(state: LabState, net: Net, device: string, destination: string): string | null {
  const route = lookup(net.rib[device]!, ip(destination));
  return route ? addressOf(state.devices[device]!, route.hops[0]!.port)?.address ?? null : null;
}

let sequence = 0;
const ephemeral = () => { sequence = (sequence + 1) % 1000; return 49200 + sequence; };

/** Sends a packet and the matching reply from whoever received it. */
export function exchange(state: LabState, net: Net, from: string, request: Omit<Packet, 'source' | 'sourcePort'> & { source?: string; sourcePort?: number }): { ok: boolean; forward: Delivery | null; back: Delivery | null } {
  const source = request.source ?? sourceAddress(state, net, from, request.destination);
  if (!source) return { ok: false, forward: null, back: null };
  const forward = send(state, net, from, { ...request, source, sourcePort: request.sourcePort ?? ephemeral() });
  if (!forward.ok) return { ok: false, forward, back: null };
  const seen = forward.packet;
  const back = send(state, net, forward.at, {
    protocol: seen.protocol, source: seen.destination, destination: seen.source,
    sourcePort: seen.icmp ? seen.sourcePort : seen.destinationPort, destinationPort: seen.icmp ? 0 : seen.sourcePort, established: true, ...(seen.icmp ? { icmp: 'echo-reply' as const } : {}),
  });
  return { ok: back.ok && back.at === from, forward, back };
}

export function ping(state: LabState, net: Net, from: string, destination: string, source?: string) {
  return exchange(state, net, from, { protocol: 'icmp', destination, destinationPort: 0, icmp: 'echo', ...(source ? { source } : {}) });
}

function listens(device: DeviceState, protocol: 'tcp' | 'udp', port: number): boolean {
  if (!isIos(device)) return Boolean(device.host?.services?.includes(port));
  if (protocol === 'udp' && port === 53) return Boolean(device.config.dnsServer);
  if (protocol === 'udp' && port === 123) return true;
  const inbound = Object.entries(device.config.lines).filter(([name]) => name.startsWith('vty')).map(([, line]) => line.transportInput ?? ['telnet', 'ssh']);
  if (port === 22) return Boolean(device.runtime.rsaModulus) && inbound.some((list) => list.includes('ssh') || list.includes('all'));
  return port === 23 && inbound.some((list) => list.includes('telnet') || list.includes('all'));
}

export function connect(state: LabState, net: Net, from: string, destination: string, port: number): { ok: boolean; reason: string; server?: string } {
  const result = exchange(state, net, from, { protocol: 'tcp', destination, destinationPort: port });
  if (!result.forward) return { ok: false, reason: 'no route to host' };
  if (!result.ok) return { ok: false, reason: result.forward.ok ? 'timed out (no reply received)' : result.forward.reason === 'filtered' ? 'administratively prohibited' : 'timed out' };
  const server = result.forward.at;
  return listens(state.devices[server]!, 'tcp', port) ? { ok: true, reason: 'connected', server } : { ok: false, reason: 'connection refused' };
}

/** Passive FTP: the client opens the control connection and then a high data port on the server. */
export function ftpPassive(state: LabState, net: Net, from: string, destination: string): { ok: boolean; reason: string; stage: 'control' | 'data' } {
  const control = connect(state, net, from, destination, 21);
  if (!control.ok) return { ok: false, reason: control.reason, stage: 'control' };
  const data = exchange(state, net, from, { protocol: 'tcp', destination, destinationPort: 50021 });
  return { ok: data.ok, reason: data.ok ? 'transfer complete' : 'data connection timed out', stage: 'data' };
}

export function resolveName(state: LabState, net: Net, from: string, name: string): { address: string | null; reason: string; query: string } {
  const device = state.devices[from]!;
  const ios = isIos(device);
  const local = ios ? device.config.hosts?.[name.toLowerCase()] : undefined;
  if (local) return { address: local, reason: 'local host table', query: name };
  const servers = ios ? device.config.nameServers ?? [] : [device.runtime.lease ? device.runtime.lease.dns : device.host?.dns].filter((item): item is string => Boolean(item));
  const suffix = ios ? device.config.domainName : device.runtime.lease?.domain ?? device.host?.domain;
  const candidates = name.includes('.') || !suffix ? [name] : [`${name}.${suffix}`, name];
  if (ios && device.config.noDomainLookup) return { address: null, reason: 'lookup disabled', query: name };
  if (servers.length === 0) return { address: null, reason: 'no DNS server configured', query: candidates[0]! };
  let reason = 'no response from the DNS server';
  for (const server of servers) {
    const reply = exchange(state, net, from, { protocol: 'udp', destination: server, destinationPort: 53 });
    if (!reply.ok || !listens(state.devices[reply.forward!.at]!, 'udp', 53)) continue;
    const table = state.devices[reply.forward!.at]!.config.hosts ?? {};
    for (const query of candidates) if (table[query.toLowerCase()]) return { address: table[query.toLowerCase()]!, reason: `answered by ${server}`, query };
    reason = 'non-existent domain';
  }
  return { address: null, reason, query: candidates[0]! };
}

export function toAddress(state: LabState, net: Net, from: string, target: string): { address: string | null; reason: string } {
  return parseIp(target) !== null ? { address: target, reason: 'literal' } : resolveName(state, net, from, target);
}

/** DISCOVER from a client, answered on the segment or through a relay agent. */
export function dhcpOffer(state: LabState, net: Net, client: string): { lease: Lease | null; reason: string; server?: string; pool?: string } {
  const device = state.devices[client]!;
  const port = l3Ports(device, state)[0];
  if (!port) return { lease: null, reason: 'no network connection' };
  let reason = 'no DHCP server answered';
  for (const end of broadcastDomain(state, net.l2, client, port)) {
    const router = state.devices[end.device]!;
    if (!isIos(router)) continue;
    const local = addressOf(router, end.port);
    if (!local || filtered(router, end.port, 'aclIn', { protocol: 'udp', source: '0.0.0.0', destination: '255.255.255.255', sourcePort: 68, destinationPort: 67 })) continue;
    const direct = offerFrom(state, router, local.address, client);
    if (direct.lease) return direct;
    if (Object.keys(router.config.dhcpPools).length > 0) reason = direct.reason;
    for (const helper of router.config.interfaces[end.port]?.helpers ?? []) {
      const relayed = exchange(state, net, router.id, { protocol: 'udp', source: local.address, destination: helper, destinationPort: 67, sourcePort: 67 });
      if (!relayed.ok) { reason = `relay to ${helper} failed`; continue; }
      const offer = offerFrom(state, state.devices[relayed.forward!.at]!, local.address, client);
      if (offer.lease) return offer;
      reason = offer.reason;
    }
  }
  return { lease: null, reason };
}

function offerFrom(state: LabState, server: DeviceState, giaddr: string, client: string): { lease: Lease | null; reason: string; server?: string; pool?: string } {
  if (!isIos(server)) return { lease: null, reason: 'not a DHCP server' };
  for (const [name, pool] of Object.entries(server.config.dhcpPools)) {
    if (!pool.network || !prefixContains(prefixText(pool.network.address, pool.network.mask), ip(giaddr))) continue;
    const length = maskBits(pool.network.mask);
    const base = networkOf(ip(pool.network.address), length);
    const inUse = new Set(Object.values(state.devices).flatMap((device) => l3Ports(device, state).map((port) => addressOf(device, port)?.address)));
    const existing = server.runtime.dhcpBindings.find((binding) => binding.client === client && binding.pool === name);
    for (let value = existing ? ip(existing.address) : base + 1; value < base + 2 ** (32 - length) - 1; value += 1) {
      const address = formatIp(value);
      const excluded = server.config.dhcpExcluded.some((range) => value >= ip(range.from) && value <= ip(range.to));
      if (excluded || (!existing && (inUse.has(address) || server.runtime.dhcpBindings.some((binding) => binding.address === address)))) continue;
      return {
        lease: {
          address, mask: pool.network.mask, server: server.id,
          ...(pool.defaultRouters?.[0] ? { gateway: pool.defaultRouters[0] } : {}), ...(pool.dnsServers?.[0] ? { dns: pool.dnsServers[0] } : {}),
          ...(pool.domainName ? { domain: pool.domainName } : {}), ...(pool.netbiosServers?.[0] ? { netbios: pool.netbiosServers[0] } : {}),
        },
        reason: 'offered', server: server.id, pool: name,
      };
    }
    return { lease: null, reason: `pool ${name} has no free addresses` };
  }
  return { lease: null, reason: `no pool covers ${giaddr}` };
}

export function acceptLease(state: LabState, client: string, offer: ReturnType<typeof dhcpOffer>): void {
  if (!offer.lease || !offer.server) return;
  state.devices[client]!.runtime.lease = offer.lease;
  const bindings = state.devices[offer.server]!.runtime.dhcpBindings;
  if (!bindings.some((binding) => binding.client === client)) bindings.push({ address: offer.lease.address, client, pool: offer.pool! });
}

export function ping6(state: LabState, net: Net, from: string, destination: string): boolean {
  const target = parseIp6(destination);
  if (target === null) return false;
  const deliver = (origin: string, address: bigint): string | null => {
    let current = state.devices[origin]!;
    for (let ttl = 0; ttl < 32; ttl += 1) {
      if (l3Ports(current, state).some((port) => l3Up(state, net.l2, current, port) && addresses6(current, port).some((item) => item.address === address))) return current.id;
      if (ttl > 0 && !(isIos(current) && current.config.ipv6Routing)) return null;
      const route = lookup6(net.rib6[current.id]!, address);
      if (!route) return null;
      const hop = route.hops[0]!;
      const wanted = hop.address ? parseIp6(hop.address)! : address;
      const next = broadcastDomain(state, net.l2, current.id, hop.port).find((end) => addresses6(state.devices[end.device]!, end.port).some((item) => item.address === wanted));
      if (!next) return null;
      current = state.devices[next.device]!;
    }
    return null;
  };
  const responder = deliver(from, target);
  if (!responder) return false;
  const route = lookup6(net.rib6[from]!, target);
  const source = route && addresses6(state.devices[from]!, route.hops[0]!.port).find((item) => !item.linkLocal);
  return Boolean(source) && deliver(responder, source!.address) === from;
}

export interface NtpStatus { synchronized: boolean; stratum: number; reference: string; reason: string; associations: Array<{ address: string; reference: string; stratum: number; selected: boolean; authenticated: boolean; key?: number }> }

export function ntpStatus(state: LabState, net: Net, device: string, depth = 0): NtpStatus {
  const ntp = state.devices[device]!.config.ntp;
  const associations: NtpStatus['associations'] = [];
  let best: { stratum: number; address: string } | null = null;
  let reason = 'no time source configured';
  for (const server of ntp.servers ?? []) {
    const entry = { address: server.address, reference: '.INIT.', stratum: 16, selected: false, authenticated: false, ...(server.key ? { key: server.key } : {}) };
    associations.push(entry);
    const reply = exchange(state, net, device, { protocol: 'udp', destination: server.address, destinationPort: 123, sourcePort: 123 });
    if (!reply.ok || depth > 6) { reason = `${server.address} is unreachable`; continue; }
    const remoteId = reply.forward!.at;
    const remote = state.devices[remoteId]!.config.ntp;
    if (server.key !== undefined) {
      const id = String(server.key);
      const mine = ntp.keys?.[id];
      const matches = mine !== undefined && mine === remote.keys?.[id] && remote.trusted?.includes(server.key);
      if (!matches || (ntp.authenticate && !ntp.trusted?.includes(server.key))) { reason = `authentication with ${server.address} failed`; entry.reference = '.AUTH.'; continue; }
      entry.authenticated = Boolean(ntp.authenticate);
    }
    const upstream = ntpStatus(state, net, remoteId, depth + 1);
    if (!upstream.synchronized || upstream.stratum >= 15) { reason = `${server.address} is not synchronized`; continue; }
    entry.reference = upstream.reference;
    entry.stratum = upstream.stratum;
    if (!best || entry.stratum < best.stratum) best = { stratum: entry.stratum, address: server.address };
  }
  if (best) associations.find((item) => item.address === best!.address)!.selected = true;
  if (best && (!ntp.master || best.stratum + 1 <= ntp.master)) return { synchronized: true, stratum: best.stratum + 1, reference: best.address, reason: 'synchronized', associations };
  if (ntp.master) return { synchronized: true, stratum: ntp.master, reference: '127.127.1.1', reason: 'local clock', associations: [{ address: '127.127.1.1', reference: '.LOCL.', stratum: ntp.master - 1, selected: true, authenticated: false }, ...associations] };
  return { synchronized: false, stratum: 16, reference: 'none', reason, associations };
}

export function freshNet(state: LabState): Net { return computeNet(state); }
export function inPrefix6(address: string, prefix: string): boolean {
  const target = parseIp6(address);
  const parsed = parsePrefix6(prefix);
  return target !== null && parsed !== null && network6(target, parsed.length) === parsed.address;
}
