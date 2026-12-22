import { aclPermits, connect, dhcpOffer, freshNet, ftpPassive, ntpStatus, ping, ping6, resolveName, toAddress } from './engine/traffic';
import { authenticate } from './engine/cli/exec';
import { buildState, cloneState } from './engine/engine';
import { formatIp, formatIp6, ip, isLinkLocal, maskLength, networkOf, parseIp6, parseVlanList, splitPrefix, wildcardMatch } from './engine/ip';
import { allows, bridgePriority, key } from './engine/l2';
import { addresses6, Net, settleOspf } from './engine/l3';
import { Config, DeviceState, isIos, LabState } from './engine/types';
import { Check, LabDefinition, LabObjective } from './definition';

export interface CheckResult { passed: boolean; label: string; required: string; actual: string }
export interface ObjectiveResult { id: string; task: string; title: string; weight: number; earned: number; passed: boolean; checks: CheckResult[] }
export interface LabGrade { attempted: boolean; fraction: number; earnedPoints: number; totalPoints: number; complete: boolean; objectives: ObjectiveResult[] }

const words = (key: string) => key.replace(/^([a-z]+)([A-Z][A-Za-z]*)$/, (_, first: string, rest: string) => `${first}${rest.replace(/[A-Z]/g, (letter) => ` ${letter.toLowerCase()}`)}`);
/** Configuration values as a student reads them, for example "acl 10, interface Serial0/0, overload". */
export function show(value: unknown): string {
  if (value === undefined || value === null) return 'not configured';
  if (Array.isArray(value)) return value.length === 0 ? 'none' : value.map(show).join(value.some((item) => typeof item === 'object') ? '; ' : ', ');
  if (typeof value === 'object') return Object.entries(value).filter(([, item]) => item !== undefined && item !== null).map(([key, item]) => (item === true ? words(key) : `${words(key)} ${show(item)}`)).join(', ') || 'none';
  return String(value);
}

/** JSON with sorted keys, so configurations compare equal whatever the command order. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.entries(value).filter(([, item]) => item !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, item]) => `${name}:${canonical(item)}`).join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}
const equal = (a: unknown, b: unknown) => canonical(a) === canonical(b);

function flatten(value: unknown, path: string[], into: Map<string, string>): void {
  if (value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length > 0) for (const [name, item] of Object.entries(value)) flatten(item, [...path, name], into);
  else if (value !== undefined) into.set(path.join(' > '), canonical(value));
}

/** Paths that differ from the starting configuration and are not covered by an allowed pattern. */
export function unexpectedChanges(initial: Config, current: Config, allow: string[]): string[] {
  const [before, after] = [new Map<string, string>(), new Map<string, string>()];
  flatten(initial, [], before);
  flatten(current, [], after);
  const patterns = allow.map((pattern) => pattern.split(' > '));
  const permitted = (path: string) => { const steps = path.split(' > '); return patterns.some((pattern) => pattern.length <= steps.length && pattern.every((step, index) => step === '*' || step === steps[index])); };
  const empty = (value: string | undefined) => value === undefined || value === '{}' || value === '[]';
  return [...new Set([...before.keys(), ...after.keys()])].filter((path) => before.get(path) !== after.get(path) && !(empty(before.get(path)) && empty(after.get(path))) && !permitted(path));
}

/** A link-local next hop is equivalent when it belongs to the interface that owns the wanted address. */
function sameHop(state: LabState, actual: string | undefined, wanted: string, family: string): boolean {
  if (actual === wanted) return true;
  const value = family === 'ipv6' && actual ? parseIp6(actual) : null;
  if (value === null || !isLinkLocal(value)) return false;
  return Object.values(state.devices).some((device) => Object.keys(device.config.interfaces).some((port) => { const list = addresses6(device, port); return list.some((item) => item.address === value) && list.some((item) => formatIp6(item.address) === wanted); }));
}

interface Scope { state: LabState; initial: LabState; net: Net }

function run(check: Check, scope: Scope): CheckResult {
  const { state, initial, net } = scope;
  const result = (passed: boolean, label: string, required: string, actual: string): CheckResult => ({ passed, label: check.label ?? label, required, actual });
  const dev = (id: string): DeviceState => state.devices[id] ?? (() => { throw new Error(`Rubric names unknown device ${id}`); })();
  switch (check.kind) {
    case 'config': {
      const root = check.startup ? dev(check.device).startup : dev(check.device).config;
      const value = check.path.reduce<unknown>((item, step) => (item && typeof item === 'object' ? (item as Record<string, unknown>)[step] : undefined), root);
      const same = (wanted: unknown) => (check.caseInsensitive && typeof value === 'string' && typeof wanted === 'string' ? value.toLowerCase() === wanted.toLowerCase() : equal(value ?? null, wanted));
      const passed = check.absent ? value === undefined : check.oneOf ? check.oneOf.some(same) : same(check.equals);
      return result(passed, `${check.device}: ${check.path.map(words).join(' ')}`, check.absent ? 'default (not configured)' : check.oneOf ? check.oneOf.map(show).join(' or ') : show(check.equals), show(value));
    }
    case 'trunk': {
      const oper = net.l2.oper.get(key(check.device, check.port));
      const allowedText = dev(check.device).config.interfaces[check.port]?.allowedVlans ?? 'all';
      const wanted = check.allowed ? parseVlanList(check.allowed)! : null;
      const allowedOk = !wanted || (Boolean(oper?.allowed) && oper!.allowed!.size === wanted.length && wanted.every((vlan) => allows(oper!, vlan)));
      const passed = Boolean(oper?.trunk) && (!check.encapsulation || oper!.encapsulation === check.encapsulation) && (!check.native || oper!.native === check.native) && allowedOk;
      return result(passed, `${check.device} ${check.port} trunk`, `operational trunk${check.encapsulation ? `, ${check.encapsulation}` : ''}${check.native ? `, native VLAN ${check.native}` : ''}${check.allowed ? `, allowed VLANs ${check.allowed}` : ''}`, oper ? `${oper.trunk ? 'trunking' : 'not trunking'}, ${oper.encapsulation}, native VLAN ${oper.native}, allowed VLANs ${allowedText}` : 'link down');
    }
    case 'etherchannel': {
      const members = check.members.map((name) => ({ name, cfg: dev(check.device).config.interfaces[name]?.channel, state: net.l2.bundle.get(key(check.device, name)) }));
      const modes = check.modes ?? (check.protocol === 'lacp' ? ['active', 'passive'] : ['desirable', 'auto']);
      const passed = members.every((item) => item.cfg?.group === check.group && modes.includes(item.cfg.mode) && item.state === 'P');
      return result(passed, `${check.device} Port-channel${check.group}`, `${check.members.join(', ')} bundled in group ${check.group}, mode ${modes.join('/')}`, members.map((item) => `${item.name}: ${item.cfg ? `group ${item.cfg.group} ${item.cfg.mode}, ${item.state === 'P' ? 'bundled' : 'not bundled'}` : 'no channel group'}`).join('; '));
    }
    case 'stpRoot': {
      const tree = net.l2.trees.get(check.vlan);
      const roots = [...new Set(Object.values(tree?.root ?? {}))];
      const ranked = Object.values(state.devices).filter((item) => item.kind === 'switch' && item.config.vlans[String(check.vlan)]).sort((a, b) => bridgePriority(a, check.vlan) - bridgePriority(b, check.vlan) || (a.mac < b.mac ? -1 : 1));
      const passed = roots.length === 1 && roots[0] === check.root && (!check.secondary || ranked[1]?.id === check.secondary);
      return result(passed, `VLAN ${check.vlan} root bridge`, `${check.root}${check.secondary ? `, then ${check.secondary} if it fails` : ''}`, `${roots.join(', ') || 'none'}${check.secondary ? `, then ${ranked[1]?.id ?? 'none'}` : ''}`);
    }
    case 'ping': {
      const clone = cloneState(state);
      const six = check.to.includes(':');
      const address = six ? check.to : toAddress(clone, net, check.from, check.to).address;
      const ok = six ? parseIp6(check.to) !== null && ping6(clone, net, check.from, check.to) : address !== null && ping(clone, net, check.from, address).ok;
      return result(ok === check.expect, `${check.from} pings ${check.to}`, check.expect ? 'replies received' : 'no replies', ok ? 'replies received' : address === null ? 'name not resolved' : 'no replies');
    }
    case 'service': {
      const clone = cloneState(state);
      const address = toAddress(clone, net, check.from, check.to).address;
      const outcome = address === null ? { ok: false, reason: 'name not resolved' } : check.service === 'ftp' ? ftpPassive(clone, net, check.from, address) : connect(clone, net, check.from, address, { http: 80, ssh: 22, telnet: 23 }[check.service]);
      return result(outcome.ok === check.expect, `${check.from} to ${check.to} with ${check.service === 'ftp' ? 'passive FTP' : check.service.toUpperCase()}`, check.expect ? 'connection works' : 'connection blocked', outcome.ok ? 'connection works' : `connection fails (${outcome.reason})`);
    }
    case 'resolve': {
      const found = resolveName(cloneState(state), net, check.from, check.name);
      return result(found.address === check.address, `${check.from} resolves ${check.name}`, check.address, found.address ?? found.reason);
    }
    case 'dhcp': {
      const clone = cloneState(state);
      for (const device of Object.values(clone.devices)) device.runtime.dhcpBindings = [];
      delete clone.devices[check.client]!.runtime.lease;
      const offer = dhcpOffer(clone, freshNet(clone), check.client);
      const wrong = Object.entries(check.lease).filter(([name, value]) => (offer.lease as unknown as Record<string, string> | null)?.[name]?.toLowerCase() !== value.toLowerCase());
      const passed = Boolean(offer.lease) && wrong.length === 0 && (!check.server || offer.server === check.server) && (!check.pool || offer.pool === check.pool) && (!check.first || offer.lease!.address === check.first);
      return result(passed, `${check.client} DHCP lease`, [check.pool && `pool ${check.pool}`, check.first && `address ${check.first}`, ...Object.entries(check.lease).map(([name, value]) => `${name} ${value}`)].filter(Boolean).join(', ') || 'a valid lease', offer.lease ? `pool ${offer.pool}, address ${offer.lease.address}${Object.keys(check.lease).map((name) => `, ${name} ${(offer.lease as unknown as Record<string, string>)[name] ?? 'missing'}`).join('')}` : `no lease (${offer.reason})`);
    }
    case 'dhcpExcluded': {
      const { network, length } = splitPrefix(check.network);
      const last = network + 2 ** (32 - length) - 2;
      const excluded: number[] = [];
      for (let value = network + 1; value <= last; value += 1) if (dev(check.device).config.dhcpExcluded.some((range) => value >= ip(range.from) && value <= ip(range.to))) excluded.push(value);
      const [from, to] = [ip(check.from), ip(check.to)];
      const passed = excluded.length === to - from + 1 && excluded[0] === from && excluded[excluded.length - 1] === to;
      return result(passed, `${check.device} excluded addresses`, from === to ? `only ${check.from}` : `only ${check.from} to ${check.to}`, excluded.length === 0 ? 'none' : excluded.length === 1 ? formatIp(excluded[0]!) : `${formatIp(excluded[0]!)} to ${formatIp(excluded[excluded.length - 1]!)} (${excluded.length} addresses)`);
    }
    case 'ospfAdvertises': {
      const device = dev(check.device);
      const process = device.config.ospf[check.process];
      const covered = (subnet: string) => {
        const { network, length } = splitPrefix(subnet);
        const inside = (address: string) => networkOf(ip(address), length) === network;
        const viaInterface = Object.values(device.config.interfaces).some((cfg) => cfg.ip && inside(cfg.ip.address) && String(cfg.ospf?.process) === check.process && cfg.ospf!.area === check.area);
        const wildcard = 2 ** (32 - length) - 1;
        const viaNetwork = process?.networks.some((item) => item.area === check.area && (check.form === 'network' ? ip(item.address) === network && ip(item.wildcard) === wildcard
          : inside(item.address) && ip(item.wildcard) <= wildcard && Object.values(device.config.interfaces).some((cfg) => cfg.ip && inside(cfg.ip.address) && wildcardMatch(ip(cfg.ip.address), ip(item.address), ip(item.wildcard)))));
        return check.form === 'network' ? viaNetwork : check.form === 'interface' ? viaInterface : viaInterface || viaNetwork;
      };
      const missing = check.subnets.filter((subnet) => !covered(subnet));
      const broad = (process?.networks ?? []).filter((item) => !check.subnets.some((subnet) => { const { network, length } = splitPrefix(subnet); return networkOf(ip(item.address), length) === network && ip(item.wildcard) <= 2 ** (32 - length) - 1; }));
      const passed = Boolean(process) && missing.length === 0 && (!check.only || broad.length === 0);
      return result(passed, `${check.device} OSPF ${check.process}`, `${check.subnets.join(', ')} in area ${check.area}${check.form === 'interface' ? ' (interface configuration)' : check.form === 'network' ? ' (network statements)' : ''}`,
        !process ? `no OSPF process ${check.process}` : missing.length ? `missing ${missing.join(', ')}` : broad.length && check.only ? `extra or too broad: ${broad.map((item) => `${item.address} ${item.wildcard} area ${item.area}`).join('; ')}` : 'advertised as required');
    }
    case 'ospfNeighbor': {
      const found = net.neighbors.find((item) => item.local.device === check.device && item.remote.device === check.neighbor);
      return result(Boolean(found), `${check.device} OSPF neighbor ${check.neighbor}`, 'neighbor relationship', found ? found.state : 'no neighbor');
    }
    case 'ospfRole': {
      const role = dev(check.device).runtime.ospfRole[check.port];
      return result(role === check.role, `${check.device} ${check.port} OSPF role`, check.role, role ?? 'not participating');
    }
    case 'route': {
      const route = net.rib[check.device]!.find((item) => item.prefix === check.prefix);
      const hop = route?.hops.find((item) => (!check.via || item.address === check.via) && (!check.port || item.port === check.port));
      return result(Boolean(hop) && (!check.source || route!.source === check.source), `${check.device} route to ${check.prefix}`, [check.source, check.via && `via ${check.via}`, check.port].filter(Boolean).join(' ') || 'present', route ? `${route.source} ${route.hops.map((item) => item.address ? `via ${item.address}` : item.port).join(', ')}` : 'not in the routing table');
    }
    case 'staticRoute': {
      const list = dev(check.device).config[check.family === 'ipv6' ? 'routes6' : 'routes'].filter((item) => item.prefix === check.prefix);
      const passed = list.some((item) => (check.nextHop ? sameHop(state, item.nextHop, check.nextHop, check.family) && (!check.nextHopOnly || !item.exitInterface) : !item.nextHop) && (!check.exitInterface || item.exitInterface === check.exitInterface) && (item.distance ?? 1) === check.distance);
      return result(passed, `${check.device} static route ${check.prefix}`, `via ${[check.exitInterface, check.nextHop].filter(Boolean).join(' ')}, distance ${check.distance}`, list.map((item) => `via ${[item.exitInterface, item.nextHop].filter(Boolean).join(' ')}, distance ${item.distance ?? 1}`).join('; ') || 'not configured');
    }
    case 'translation': {
      const clone = cloneState(state);
      clone.devices[check.device]!.runtime.natTranslations = [];
      const ok = ping(clone, net, check.from, check.to).ok;
      const seen = clone.devices[check.device]!.runtime.natTranslations[0]?.insideGlobal.split(':')[0];
      return result(ok && seen === check.global, `${check.from} reaches ${check.to} through NAT`, `translated to ${check.global}, replies received`, `${seen ? `translated to ${seen}` : 'not translated'}, ${ok ? 'replies received' : 'no replies'}`);
    }
    case 'aclShape': {
      const sequences = dev(check.device).config.acls[check.acl]?.entries.map((entry) => entry.sequence) ?? [];
      return result(equal(sequences, check.sequences), `${check.device} access list ${check.acl} structure`, `sequence numbers ${check.sequences.join(', ')}`, sequences.join(', ') || 'missing');
    }
    case 'aclPermits': {
      const acl = dev(check.device).config.acls[check.acl];
      const permits = Boolean(acl && acl.entries.length > 0) && aclPermits(acl, { protocol: 'icmp', source: check.source, destination: '198.18.0.1', sourcePort: 1, destinationPort: 0, icmp: 'echo' });
      return result(permits === check.expect, `${check.device} access list ${check.acl} and ${check.source}`, check.expect ? 'permitted' : 'not permitted', acl ? (permits ? 'permitted' : 'not permitted') : 'access list missing');
    }
    case 'ntp': {
      const status = ntpStatus(cloneState(state), net, check.device);
      const peer = status.associations.find((item) => item.selected);
      const passed = status.synchronized && status.stratum === check.stratum && (!check.reference || status.reference === check.reference) && (check.authenticated === undefined || Boolean(peer?.authenticated) === check.authenticated);
      return result(passed, `${check.device} clock`, `synchronized at stratum ${check.stratum}${check.reference ? ` to ${check.reference}` : ''}${check.authenticated ? ', authenticated' : ''}`, status.synchronized ? `stratum ${status.stratum}, reference ${status.reference}${peer?.authenticated ? ', authenticated' : ', not authenticated'}` : `not synchronized (${status.reason})`);
    }
    case 'ssh': {
      const device = dev(check.device);
      const modulus = device.runtime.rsaModulus;
      const passed = Boolean(modulus) && (!check.version || (modulus! >= 768 && device.config.sshVersion === 2)) && (!check.modulus || modulus === check.modulus) && (!check.domain || device.config.domainName?.toLowerCase() === check.domain.toLowerCase());
      return result(passed, `${check.device} SSH server`, [check.version && 'SSH version 2 only', check.modulus && `${check.modulus}-bit RSA key`, check.domain && `domain ${check.domain}`].filter(Boolean).join(', ') || 'RSA key present', `${device.config.sshVersion ? `version ${device.config.sshVersion}` : 'version not restricted'}, ${modulus ? `${modulus}-bit key` : 'no RSA key'}, domain ${device.config.domainName ?? 'not set'}`);
    }
    case 'login': {
      const good = authenticate(dev(check.device), check.line, check.username, check.password);
      const bad = authenticate(dev(check.device), check.line, check.username, `${check.password}x`) || authenticate(dev(check.device), check.line, 'nobody', '');
      return result(good && !bad, `${check.device} line ${check.line} login`, `${check.username} is accepted, others are refused`, good ? (bad ? 'anyone is accepted' : 'works as required') : 'the user cannot log in');
    }
    case 'discovery': {
      const { config } = dev(check.device);
      const cfg = config.interfaces[check.port]!;
      const [send, receive] = check.protocol === 'cdp' ? [!config.cdpDisabled && !cfg.cdpDisabled, !config.cdpDisabled && !cfg.cdpDisabled] : [Boolean(config.lldpRun) && !cfg.lldpNoTransmit, Boolean(config.lldpRun) && !cfg.lldpNoReceive];
      const text = send && receive ? 'enabled' : !send && !receive ? 'disabled' : `partly enabled (${send ? 'transmit' : 'receive'} only)`;
      return result(text === (check.enabled ? 'enabled' : 'disabled'), `${check.device} ${check.port} ${check.protocol.toUpperCase()}`, check.enabled ? 'enabled' : 'disabled', text);
    }
    case 'portSecurity': {
      const outcome = violate(state, check.device, check.port, check.maximum);
      const passed = outcome.accepted === check.maximum && outcome.action === check.violation;
      return result(passed, `${check.device} ${check.port} port security`, `${check.maximum} devices allowed, then ${check.violation}`, outcome.accepted === Infinity ? 'not enforced' : `${outcome.accepted} devices allowed, then ${outcome.action}`);
    }
    case 'rootGuard': {
      const clone = cloneState(state);
      const template = Object.values(clone.devices).find((item) => item.kind === 'switch')!;
      const rogue: DeviceState = structuredClone({ ...template, id: '__rogue', mac: '0000.0000.0001', startup: null });
      rogue.config = { ...structuredClone(template.config), hostname: 'rogue', interfaces: { 'FastEthernet0/1': {} }, stp: { priority: Object.fromEntries(Object.keys(template.config.vlans).map((id) => [id, 0])) } };
      rogue.runtime.errDisabled = {};
      const access = String(dev(check.device).config.interfaces[check.port]?.accessVlan ?? 1);
      if (access !== '1') rogue.config.interfaces['FastEthernet0/1']!.accessVlan = Number(access);
      clone.devices.__rogue = rogue;
      clone.links = clone.links.filter((link) => ![link.a, link.b].some((end) => end.device === check.device && end.port === check.port));
      clone.links.push({ a: { device: check.device, port: check.port }, b: { device: '__rogue', port: 'FastEthernet0/1' } });
      const role = freshNet(clone).l2.trees.get(Number(access))?.roles[key(check.device, check.port)];
      return result(role === 'inconsistent', `${check.device} ${check.port} receiving a superior BPDU`, 'root-inconsistent', role === 'inconsistent' ? 'root-inconsistent' : dev(check.device).config.interfaces[check.port]?.bpduguard === 'enable' ? 'BPDU guard would err-disable the port instead' : 'the port accepts the new root bridge');
    }
    case 'parked': {
      const { config } = dev(check.device);
      const id = Object.entries(config.vlans).find(([, item]) => item.name === check.vlanName)?.[0];
      const wrong = check.ports.filter((name) => { const cfg = config.interfaces[name]; return !cfg?.shutdown || !id || String(cfg.accessVlan ?? 1) !== id || cfg.mode === 'trunk'; });
      return result(wrong.length === 0, `${check.device} unused ports`, `in VLAN ${check.vlanName} and shut down`, wrong.length === 0 ? 'all parked and shut down' : `not parked or still enabled: ${wrong.join(', ')}`);
    }
    case 'saved': {
      const device = dev(check.device);
      const changed = !equal(device.config, initial.devices[check.device]!.config);
      const matches = Boolean(device.startup) && equal(device.startup, device.config);
      return result(changed && matches, `${check.device} startup configuration`, 'matches the running configuration', !changed ? 'nothing was configured' : matches ? 'saved' : 'running configuration has unsaved changes');
    }
    case 'unchanged': {
      const changes = check.devices.flatMap((id) => unexpectedChanges(initial.devices[id]!.config, dev(id).config, check.allow).map((path) => `${id}: ${path}`));
      return result(changes.length === 0, 'No other configuration changes', 'only the changes the tasks need', changes.length === 0 ? 'no unexpected changes' : changes.slice(0, 6).join('; '));
    }
    case 'failure': {
      const clone = cloneState(state);
      for (const [device, port] of check.shut) clone.devices[device]!.config.interfaces[port]!.shutdown = true;
      settleOspf(clone);
      const inner = check.then.map((item) => run(item, { state: clone, initial, net: freshNet(clone) }));
      return result(inner.every((item) => item.passed), `If ${check.shut.map(([device, port]) => `${device} ${port}`).join(' and ')} fails`, inner.map((item) => `${item.label}: ${item.required}`).join('; '), inner.map((item) => `${item.label}: ${item.actual}`).join('; '));
    }
    case 'reelection': {
      const clone = cloneState(state);
      for (const device of Object.values(clone.devices)) Object.assign(device.runtime, { ospfRole: {}, ospfRid: {} });
      settleOspf(clone);
      const roles = check.roles.map(([device, port, role]) => ({ device, role, actual: clone.devices[device]!.runtime.ospfRole[port] ?? 'not participating' }));
      return result(roles.every((item) => item.actual === item.role), 'Election after every router restarts', roles.map((item) => `${item.device} ${item.role}`).join(', '), roles.map((item) => `${item.device} ${item.actual}`).join(', '));
    }
    case 'ipv6Address': {
      const list = addresses6(dev(check.device), check.port).filter((item) => !item.linkLocal).map((item) => `${formatIp6(item.address)}/${item.length}`);
      return result(list.length === 1 && list[0] === check.address, `${check.device} ${check.port} IPv6 address`, check.address, list.join(', ') || 'no global address');
    }
    case 'lastUsable': {
      const address = dev(check.device).config.interfaces[check.port]?.ip;
      const size = 2 ** (32 - check.length);
      const outer = splitPrefix(check.network);
      const value = address ? ip(address.address) : 0;
      const correct = Boolean(address) && maskLength(address!.mask) === check.length && networkOf(value, outer.length) === outer.network && value % size === size - 2;
      const unreachable = correct ? check.reachableFrom.filter((from) => !ping(cloneState(state), net, from, address!.address).ok) : [];
      return result(correct && unreachable.length === 0, `${check.device} ${check.port} address`, `last usable address of a /${check.length} subnet in ${check.network}${check.reachableFrom.length ? `, reachable from ${check.reachableFrom.join(' and ')}` : ''}`, address ? `${address.address} ${address.mask}${unreachable.length ? `, not reachable from ${unreachable.join(' and ')}` : ''}` : 'no address');
    }
    case 'anyOf': {
      const inner = check.checks.map((item) => run(item, scope));
      return result(inner.some((item) => item.passed), inner[0]!.label, inner.map((item) => item.required).join(' or '), (inner.find((item) => item.passed) ?? inner[0]!).actual);
    }
  }
}

/** Presents one more device than allowed to a secured port and reports what the switch does. */
export function violate(state: LabState, deviceId: string, port: string, maximum: number): { accepted: number; action: string } {
  const security = state.devices[deviceId]!.config.interfaces[port]?.portSecurity;
  if (!security?.enabled) return { accepted: Infinity, action: 'none' };
  void maximum;
  return { accepted: security.maximum ?? 1, action: security.violation ?? 'shutdown' };
}

export function gradeLab(definition: LabDefinition, state: LabState): LabGrade {
  const initial = buildState(definition.network);
  const scope: Scope = { state, initial, net: freshNet(state) };
  const attempted = state.changed && Object.values(state.devices).some((device) => isIos(device) && (!equal(device.config, initial.devices[device.id]!.config) || (device.runtime.rsaModulus ?? 0) !== (initial.devices[device.id]!.runtime.rsaModulus ?? 0)));
  const evaluate = (objective: LabObjective): CheckResult[] => objective.checks.map((check) => run(check, scope));
  const results = definition.objectives.map((objective) => { const checks = evaluate(objective); return { objective, checks, passed: checks.every((item) => item.passed) }; });
  // Restrictions hold before any work is done, so they count in proportion to the work completed.
  const work = results.filter((item) => !item.objective.guard);
  const workWeight = work.reduce((sum, item) => sum + item.objective.weight, 0);
  const progress = workWeight === 0 ? 0 : work.reduce((sum, item) => sum + (item.passed ? item.objective.weight : 0), 0) / workWeight;
  const objectives = results.map(({ objective, checks, passed }): ObjectiveResult => {
    const earned = !attempted || !passed ? 0 : objective.guard ? objective.weight * progress : objective.weight;
    return { id: objective.id, task: objective.task, title: objective.title, weight: objective.weight, earned: Number(earned.toFixed(4)), passed: attempted && passed && earned > 0, checks };
  });
  const totalPoints = objectives.reduce((sum, item) => sum + item.weight, 0);
  const earnedPoints = Number(objectives.reduce((sum, item) => sum + item.earned, 0).toFixed(4));
  return { attempted, fraction: Number((earnedPoints / totalPoints).toFixed(6)), earnedPoints, totalPoints, complete: objectives.every((item) => item.passed) && earnedPoints === totalPoints, objectives };
}
