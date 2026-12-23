import { isSerial, isVirtual, shortInterface } from './interfaces';
import { parseVlanList } from './ip';
import { DeviceState, IfCfg, LabState } from './types';

/**
 * Layer 2 view of the lab: link state, EtherChannel bundling, trunk negotiation and one
 * spanning tree per VLAN, all recomputed from the current configurations.
 */
export interface End { device: string; port: string }
export interface LogicalLink { a: End; b: End; members: Array<[string, string]>; cost: number }
export interface PortOper { trunk: boolean; encapsulation: 'dot1q' | 'isl'; native: number; allowed: Set<number> | null; access: number }
export type StpRole = 'root' | 'designated' | 'blocked' | 'inconsistent';
export interface StpTree {
  vlan: number;
  /** Root bridge device, per switch (partitions may have several). */
  root: Record<string, string>;
  cost: Record<string, number>;
  roles: Record<string, StpRole>;
}
export type BundleState = 'P' | 'I' | 's' | 'D';
export interface L2 {
  links: LogicalLink[];
  oper: Map<string, PortOper>;
  bundle: Map<string, BundleState>;
  trees: Map<number, StpTree>;
}

export const key = (device: string, port: string) => `${device}|${port}`;

export function portCfg(device: DeviceState, port: string): IfCfg {
  return device.config.interfaces[port] ?? {};
}

export function adminUp(device: DeviceState, port: string): boolean {
  if (device.kind === 'host' || device.kind === 'server' || device.kind === 'cloud') return true;
  const cfg = device.config.interfaces[port];
  return Boolean(cfg) && !cfg!.shutdown && !device.runtime.errDisabled[port];
}

export function peerOf(state: LabState, device: string, port: string): End | null {
  for (const link of state.links) {
    if (link.a.device === device && link.a.port === port) return link.b;
    if (link.b.device === device && link.b.port === port) return link.a;
  }
  return null;
}

/** Line protocol of a physical port: cabled and enabled at both ends. */
export function linkUp(state: LabState, device: string, port: string): boolean {
  const peer = peerOf(state, device, port);
  const self = state.devices[device];
  const other = peer && state.devices[peer.device];
  return Boolean(self && other && adminUp(self, port) && adminUp(other, peer!.port));
}

const SWITCHPORT_KEYS = ['mode', 'accessVlan', 'encapsulation', 'nativeVlan', 'allowedVlans'] as const;
/** Members carry the same switchport settings as their port-channel, or IOS suspends them. */
export function sameSwitchport(a: IfCfg, b: IfCfg): boolean {
  return SWITCHPORT_KEYS.every((name) => (a[name] ?? null) === (b[name] ?? null));
}

function negotiates(a: IfCfg, b: IfCfg): boolean {
  const pair = [a.channel?.mode, b.channel?.mode];
  if (pair.every((mode) => mode === 'on')) return true;
  if (pair.every((mode) => mode === 'active' || mode === 'passive')) return pair.includes('active');
  if (pair.every((mode) => mode === 'desirable' || mode === 'auto')) return pair.includes('desirable');
  return false;
}

export const mayTrunk = (cfg: IfCfg) => cfg.mode !== 'access';

function negotiatedTrunk(self: IfCfg, peer: IfCfg | null): boolean {
  if (self.mode === 'trunk') return true;
  if (self.mode === 'access' || !peer) return false;
  const speaks = !peer.nonegotiate && !self.nonegotiate;
  if (!speaks) return false;
  if (self.mode === 'dynamic desirable') return peer.mode !== 'access';
  return peer.mode === 'trunk' || peer.mode === 'dynamic desirable';
}

function operOf(self: IfCfg, peer: IfCfg | null, device: DeviceState): PortOper {
  const encapsulation = self.encapsulation ?? (device.platform.islCapable ? peer?.encapsulation ?? 'isl' : 'dot1q');
  return {
    trunk: negotiatedTrunk(self, peer),
    encapsulation,
    native: self.nativeVlan ?? 1,
    allowed: self.allowedVlans === undefined ? null : new Set(self.allowedVlans === 'none' ? [] : parseVlanList(self.allowedVlans) ?? []),
    access: self.accessVlan ?? 1,
  };
}

export const allows = (oper: PortOper, vlan: number) => oper.allowed === null || oper.allowed.has(vlan);
export const hasVlan = (device: DeviceState, vlan: number) => Boolean(device.config.vlans[String(vlan)]);

/** VLAN a frame of `vlan` sent out of `from` is received in at `to`, or null if it is dropped. */
export function carried(from: PortOper, to: PortOper, vlan: number): number | null {
  if (from.trunk && !allows(from, vlan)) return null;
  if (!from.trunk && from.access !== vlan) return null;
  if (from.trunk && to.trunk && from.encapsulation !== to.encapsulation) return null;
  const tagged = from.trunk && (from.encapsulation === 'isl' || from.native !== vlan);
  if (tagged) return to.trunk && allows(to, vlan) && (to.encapsulation === 'isl' || to.native !== vlan) ? vlan : null;
  const received = to.trunk ? to.native : to.access;
  if (to.trunk && !allows(to, received)) return null;
  // PVST+ blocks a trunk whose native VLANs differ instead of leaking between VLANs.
  if (from.trunk && to.trunk && received !== vlan) return null;
  return received;
}

export function computeL2(state: LabState): L2 {
  const links: LogicalLink[] = [];
  const bundle: L2['bundle'] = new Map();
  const channels = new Map<string, LogicalLink>();

  for (const link of state.links) {
    const [a, b] = [state.devices[link.a.device]!, state.devices[link.b.device]!];
    const [cfgA, cfgB] = [portCfg(a, link.a.port), portCfg(b, link.b.port)];
    const up = linkUp(state, a.id, link.a.port);
    if (!up) {
      if (cfgA.channel) bundle.set(key(a.id, link.a.port), 'D');
      if (cfgB.channel) bundle.set(key(b.id, link.b.port), 'D');
      continue;
    }
    const cost = /^Gig/.test(link.a.port) ? 4 : isSerial(link.a.port) ? 100 : 19;
    if (a.kind === 'switch' && b.kind === 'switch' && (cfgA.channel || cfgB.channel)) {
      const poA = `Port-channel${cfgA.channel?.group}`;
      const poB = `Port-channel${cfgB.channel?.group}`;
      const poCfgA = a.config.interfaces[poA];
      const poCfgB = b.config.interfaces[poB];
      const consistentA = !cfgA.channel || (poCfgA && !poCfgA.shutdown && sameSwitchport(cfgA, poCfgA));
      const consistentB = !cfgB.channel || (poCfgB && !poCfgB.shutdown && sameSwitchport(cfgB, poCfgB));
      if (cfgA.channel && cfgB.channel && negotiates(cfgA, cfgB) && consistentA && consistentB) {
        const id = `${key(a.id, poA)}~${key(b.id, poB)}`;
        const existing = channels.get(id);
        if (existing) { existing.members.push([link.a.port, link.b.port]); existing.cost = cost === 19 ? 12 : 3; }
        else {
          const created: LogicalLink = { a: { device: a.id, port: poA }, b: { device: b.id, port: poB }, members: [[link.a.port, link.b.port]], cost };
          channels.set(id, created);
          links.push(created);
        }
        bundle.set(key(a.id, link.a.port), 'P');
        bundle.set(key(b.id, link.b.port), 'P');
        continue;
      }
      const stateA: BundleState = consistentA && cfgA.channel?.mode !== 'on' ? 'I' : 's';
      const stateB: BundleState = consistentB && cfgB.channel?.mode !== 'on' ? 'I' : 's';
      if (cfgA.channel) bundle.set(key(a.id, link.a.port), stateA);
      if (cfgB.channel) bundle.set(key(b.id, link.b.port), stateB);
      if ((cfgA.channel && stateA === 's') || (cfgB.channel && stateB === 's')) continue;
    }
    links.push({ a: { ...link.a }, b: { ...link.b }, members: [[link.a.port, link.b.port]], cost });
  }

  const oper: L2['oper'] = new Map();
  for (const link of links) {
    for (const [self, peer] of [[link.a, link.b], [link.b, link.a]] as const) {
      const device = state.devices[self.device]!;
      if (device.kind !== 'switch') continue;
      const other = state.devices[peer.device]!;
      oper.set(key(self.device, self.port), operOf(portCfg(device, self.port), other.kind === 'switch' ? portCfg(other, peer.port) : null, device));
    }
  }

  const trees: L2['trees'] = new Map();
  const vlans = new Set<number>();
  for (const device of Object.values(state.devices)) if (device.kind === 'switch') Object.keys(device.config.vlans).forEach((vlan) => vlans.add(Number(vlan)));
  for (const vlan of vlans) trees.set(vlan, spanningTree(state, links, oper, vlan));
  return { links, oper, bundle, trees };
}

export function bridgePriority(device: DeviceState, vlan: number): number {
  return (device.config.stp.priority?.[String(vlan)] ?? 32768) + vlan;
}

interface Vector { root: string; cost: number; sender: string; port: number }

function spanningTree(state: LabState, links: LogicalLink[], oper: L2['oper'], vlan: number): StpTree {
  const switches = Object.values(state.devices).filter((device) => device.kind === 'switch' && hasVlan(device, vlan));
  const bridgeId = Object.fromEntries(switches.map((device) => [device.id, `${String(bridgePriority(device, vlan)).padStart(5, '0')}.${device.mac}`]));
  const owner = Object.fromEntries(switches.map((device) => [bridgeId[device.id]!, device.id]));
  const ports = Object.fromEntries(switches.map((device) => [device.id, [] as Array<{ port: string; index: number; peer: End; peerIndex: number; cost: number; guarded: boolean }>]));
  const portIndex = (device: string, port: string) => (port.startsWith('Port-channel') ? 1000 : 0) + Object.keys(state.devices[device]!.config.interfaces).indexOf(port);
  for (const link of links) {
    for (const [self, peer] of [[link.a, link.b], [link.b, link.a]] as const) {
      if (!ports[self.device] || !ports[peer.device]) continue;
      const mine = oper.get(key(self.device, self.port))!;
      const theirs = oper.get(key(peer.device, peer.port))!;
      if (carried(mine, theirs, vlan) !== vlan || carried(theirs, mine, vlan) !== vlan) continue;
      ports[self.device]!.push({
        port: self.port, index: portIndex(self.device, self.port), peer: { ...peer }, peerIndex: portIndex(peer.device, peer.port), cost: link.cost,
        guarded: portCfg(state.devices[self.device]!, self.port).guard === 'root',
      });
    }
  }
  const less = (a: Vector, b: Vector) => a.root !== b.root ? a.root < b.root : a.cost !== b.cost ? a.cost < b.cost : a.sender !== b.sender ? a.sender < b.sender : a.port < b.port;
  let best: Record<string, Vector & { via?: string }> = Object.fromEntries(switches.map((device) => [device.id, { root: bridgeId[device.id]!, cost: 0, sender: bridgeId[device.id]!, port: 0 }]));
  for (let round = 0; round < switches.length * 2 + 2; round += 1) {
    const next: typeof best = {};
    for (const device of switches) {
      let chosen: Vector & { via?: string; local?: number } = { root: bridgeId[device.id]!, cost: 0, sender: bridgeId[device.id]!, port: 0 };
      for (const port of ports[device.id]!) {
        const heard = best[port.peer.device]!;
        if (port.guarded || heard.via === port.peer.port) continue;
        const offer = { root: heard.root, cost: heard.cost + port.cost, sender: bridgeId[port.peer.device]!, port: port.peerIndex, via: port.port, local: port.index };
        if (less(offer, chosen) || (!less(chosen, offer) && (chosen.local ?? Infinity) > port.index && chosen.via)) chosen = offer;
      }
      next[device.id] = chosen;
    }
    best = next;
  }
  const roles: StpTree['roles'] = {};
  for (const device of switches) {
    const mine = best[device.id]!;
    for (const port of ports[device.id]!) {
      const theirs = best[port.peer.device]!;
      const id = key(device.id, port.port);
      const here: Vector = { root: mine.root, cost: mine.cost, sender: bridgeId[device.id]!, port: port.index };
      const there: Vector = { root: theirs.root, cost: theirs.cost, sender: bridgeId[port.peer.device]!, port: port.peerIndex };
      if (port.guarded && theirs.root < mine.root) roles[id] = 'inconsistent';
      else if (mine.via === port.port) roles[id] = 'root';
      else if (theirs.via === port.peer.port || less(here, there)) roles[id] = 'designated';
      else roles[id] = 'blocked';
    }
  }
  return {
    vlan,
    root: Object.fromEntries(switches.map((device) => [device.id, owner[best[device.id]!.root]!])),
    cost: Object.fromEntries(switches.map((device) => [device.id, best[device.id]!.cost])),
    roles,
  };
}

export function forwarding(l2: L2, device: string, port: string, vlan: number): boolean {
  const role = l2.trees.get(vlan)?.roles[key(device, port)];
  return role !== 'blocked' && role !== 'inconsistent';
}

/** Every Layer 3 endpoint in the same broadcast domain as `device`/`port` (excluding itself). */
export function broadcastDomain(state: LabState, l2: L2, device: string, port: string): End[] {
  const found: End[] = [];
  const visited = new Set<string>();
  const queue: Array<{ device: string; vlan: number }> = [];
  const enter = (switchId: string, vlan: number) => {
    const id = `${switchId}#${vlan}`;
    if (visited.has(id) || !hasVlan(state.devices[switchId]!, vlan)) return;
    visited.add(id);
    queue.push({ device: switchId, vlan });
  };
  const svi = /^Vlan(\d+)$/.exec(port);
  if (svi) enter(device, Number(svi[1]));
  else {
    const link = l2.links.find((item) => [item.a, item.b].some((end) => end.device === device && end.port === port));
    if (!link) return [];
    const peer = link.a.device === device && link.a.port === port ? link.b : link.a;
    const other = state.devices[peer.device]!;
    if (other.kind !== 'switch') return [peer];
    const oper = l2.oper.get(key(peer.device, peer.port))!;
    enter(peer.device, oper.trunk ? oper.native : oper.access);
  }
  while (queue.length > 0) {
    const node = queue.shift()!;
    const self = state.devices[node.device]!;
    const sviName = `Vlan${node.vlan}`;
    if (self.config.interfaces[sviName] && !self.config.interfaces[sviName]!.shutdown) found.push({ device: node.device, port: sviName });
    for (const link of l2.links) {
      for (const [mine, peer] of [[link.a, link.b], [link.b, link.a]] as const) {
        if (mine.device !== node.device) continue;
        const oper = l2.oper.get(key(mine.device, mine.port))!;
        const other = state.devices[peer.device]!;
        if (other.kind !== 'switch') {
          if ((oper.trunk ? oper.native : oper.access) === node.vlan) found.push({ ...peer });
          continue;
        }
        const target = l2.oper.get(key(peer.device, peer.port))!;
        const received = carried(oper, target, node.vlan);
        if (received === null || !forwarding(l2, mine.device, mine.port, node.vlan) || !forwarding(l2, peer.device, peer.port, received)) continue;
        enter(peer.device, received);
      }
    }
  }
  return found.filter((end) => !(end.device === device && end.port === port));
}

export function describePort(port: string) { return isVirtual(port) ? port : shortInterface(port); }
