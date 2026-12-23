import { formatAce } from '../acl';
import { compareInterfaces, isSerial, isVirtual, shortInterface } from '../interfaces';
import { formatIp, formatIp6, inverseMask, ip, networkOf, parseIp, prefixText, splitPrefix } from '../ip';
import { allows, bridgePriority, broadcastDomain, hasVlan, key, peerOf } from '../l2';
import { addresses6, interfaceCost, l3Up, lookup, macOf, maskBits, OspfInterface, Route } from '../l3';
import { interfaceLines, renderConfig, type5 } from '../render';
import { ntpStatus } from '../traffic';
import { Config, DeviceState, IfCfg, Mode } from '../types';
import { CliError, Ctx, Grammar, Handler } from './grammar';

/** Every show command renders the current state; nothing here knows which lab is running. */
export const showGrammar = new Grammar();
const BOTH: Mode[] = ['user', 'exec'];
const add = (kinds: string, pattern: string, run: Handler, modes: Mode[] = BOTH) => showGrammar.add(modes, kinds, `show ${pattern}`, run);
const pad = (text: string | number, width: number) => String(text).padEnd(width);
const left = (text: string | number, width: number) => String(text).padStart(width);
const cfgOf = (ctx: Ctx) => ctx.device.config;
const ports = (ctx: Ctx) => Object.keys(cfgOf(ctx).interfaces).sort(compareInterfaces);
const physical = (ctx: Ctx) => ports(ctx).filter((name) => !isVirtual(name));
const need = (ctx: Ctx, name: string): IfCfg => cfgOf(ctx).interfaces[name] ?? (() => { throw new CliError("% Invalid input detected at '^' marker."); })();
const print = (ctx: Ctx, ...lines: string[]) => { ctx.out.push(...lines); };

export function status(ctx: Ctx, name: string): { line: string; protocol: string } {
  const cfg = need(ctx, name);
  if (cfg.shutdown) return { line: 'administratively down', protocol: 'down' };
  if (ctx.device.runtime.errDisabled[name]) return { line: 'down', protocol: 'down (err-disabled)' };
  const up = l3Up(ctx.state, ctx.net().l2, ctx.device, name);
  return { line: up ? 'up' : 'down', protocol: up ? 'up' : 'down' };
}

const running = (ctx: Ctx, cfg: Config) => { const lines = renderConfig(ctx.device, cfg); print(ctx, `Current configuration : ${lines.join('\n').length} bytes`, ...lines); };
add('rs', 'running-config', (ctx) => { print(ctx, 'Building configuration...', ''); running(ctx, cfgOf(ctx)); }, ['exec']);
add('rs', 'running-config interface <name:iface>', (ctx) => print(ctx, 'Building configuration...', '', 'Current configuration :', '!', ...interfaceLines(ctx.args.name!, need(ctx, ctx.args.name!), ctx.device.kind), 'end'), ['exec']);
add('rs', 'startup-config', (ctx) => { if (!ctx.device.startup) print(ctx, 'startup-config is not present'); else { const lines = renderConfig(ctx.device, ctx.device.startup); print(ctx, `Using ${lines.join('\n').length} out of 65536 bytes`, ...lines); } }, ['exec']);
add('rs', 'version', (ctx) => print(ctx, 'CCNA Lab Simulator, IOS-style command line (educational simulation, not Cisco software)', `${cfgOf(ctx).hostname} uptime is 1 hour, 2 minutes`, `Platform: simulated ${ctx.device.kind}`));
add('rs', 'clock', (ctx) => print(ctx, `${ntpStatus(ctx.state, ctx.net(), ctx.device.id).synchronized ? '' : '*'}10:15:00.000 UTC Mon Jan 5 2026`));
add('rs', 'history', (ctx) => print(ctx, 'Use the up and down arrow keys to recall earlier commands.'));
add('rs', 'privilege', (ctx) => print(ctx, `Current privilege level is ${ctx.device.session.mode === 'user' ? 1 : 15}`));
add('rs', 'users', (ctx) => print(ctx, '    Line       User       Host(s)              Idle       Location', '*  0 con 0                idle                 00:00:00'));
add('rs', 'logging', (ctx) => print(ctx, 'Syslog logging: enabled', 'Console logging: level debugging', '', 'Log Buffer:', ...ctx.device.runtime.log));
add('rs', 'hosts', (ctx) => print(ctx, `Default domain is ${cfgOf(ctx).domainName ?? 'not set'}`, `Name/address lookup uses ${cfgOf(ctx).noDomainLookup ? 'static mappings' : 'domain service'}`, `Name servers are ${cfgOf(ctx).nameServers?.join(', ') ?? '255.255.255.255'}`, '', 'Host                      Port  Flags      Age Type   Address(es)', ...Object.entries(cfgOf(ctx).hosts ?? {}).map(([name, address]) => `${pad(name, 26)}None  (perm, OK)  0   IP    ${address}`)));

add('rs', 'ip interface brief', (ctx) => {
  print(ctx, 'Interface                  IP-Address      OK? Method Status                Protocol');
  for (const name of ports(ctx)) { const state = status(ctx, name); print(ctx, `${pad(name, 27)}${pad(cfgOf(ctx).interfaces[name]!.ip?.address ?? 'unassigned', 16)}YES ${pad(cfgOf(ctx).interfaces[name]!.ip ? 'manual' : 'unset', 7)}${pad(state.line, 22)}${state.protocol.split(' ')[0]}`); }
});
add('rs', 'ip interface [<name:iface>]', (ctx) => {
  for (const name of ctx.args.name ? [ctx.args.name] : ports(ctx)) {
    const cfg = need(ctx, name);
    const state = status(ctx, name);
    print(ctx, `${name} is ${state.line}, line protocol is ${state.protocol}`);
    if (!cfg.ip) { print(ctx, '  Internet protocol processing disabled'); continue; }
    print(ctx, `  Internet address is ${cfg.ip.address}/${maskBits(cfg.ip.mask)}`, '  Broadcast address is 255.255.255.255', `  Helper address is ${cfg.helpers?.join(', ') ?? 'not set'}`, `  Outgoing access list is ${cfg.aclOut ?? 'not set'}`, `  Inbound  access list is ${cfg.aclIn ?? 'not set'}`, ...(cfg.nat ? [`  Network address translation: ${cfg.nat} interface`] : []));
  }
});
add('rs', 'interfaces [<name:iface>]', (ctx) => {
  for (const name of ctx.args.name ? [ctx.args.name] : ports(ctx)) {
    const cfg = need(ctx, name);
    const state = status(ctx, name);
    const bandwidth = cfg.bandwidth ?? (name.startsWith('Loopback') ? 8000000 : isSerial(name) ? 1544 : name.startsWith('Gig') ? 1000000 : 100000);
    print(ctx, `${name} is ${state.line}, line protocol is ${state.protocol}`, `  Hardware is ${name.replace(/[\d/]+$/, '')}, address is ${macOf(ctx.device, name)}`, ...(cfg.description ? [`  Description: ${cfg.description}`] : []), ...(cfg.ip ? [`  Internet address is ${cfg.ip.address}/${maskBits(cfg.ip.mask)}`] : []), `  MTU 1500 bytes, BW ${bandwidth} Kbit/sec`, '     reliability 255/255, txload 1/255, rxload 1/255', '     0 input errors, 0 CRC, 0 frame', '     0 output errors, 0 collisions');
  }
});
add('rs', 'interfaces description', (ctx) => { print(ctx, 'Interface                      Status         Protocol Description'); for (const name of ports(ctx)) { const state = status(ctx, name); print(ctx, `${pad(shortInterface(name), 31)}${pad(state.line === 'administratively down' ? 'admin down' : state.line, 15)}${pad(state.protocol.split(' ')[0]!, 9)}${cfgOf(ctx).interfaces[name]!.description ?? ''}`); } });

// ---------------------------------------------------------------- switching
const operOf = (ctx: Ctx, name: string) => ctx.net().l2.oper.get(key(ctx.device.id, name));
const bundled = (ctx: Ctx, name: string) => ctx.net().l2.bundle.get(key(ctx.device.id, name)) === 'P';
const logicalPorts = (ctx: Ctx) => ports(ctx).filter((name) => !/^(Vlan|Loopback)/.test(name) && !bundled(ctx, name));
const encapsulation = (ctx: Ctx, name: string) => operOf(ctx, name)?.encapsulation ?? cfgOf(ctx).interfaces[name]!.encapsulation ?? 'dot1q';
const activeVlans = (ctx: Ctx, name: string) => { const oper = operOf(ctx, name)!; return Object.keys(cfgOf(ctx).vlans).map(Number).filter((vlan) => allows(oper, vlan)); };
add('s', 'vlan [brief]', (ctx) => {
  print(ctx, 'VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------');
  for (const [id, vlan] of Object.entries(cfgOf(ctx).vlans)) {
    const members = logicalPorts(ctx).filter((name) => !operOf(ctx, name)?.trunk && !(cfgOf(ctx).interfaces[name]!.mode === 'trunk' && !operOf(ctx, name)) && (cfgOf(ctx).interfaces[name]!.accessVlan ?? 1) === Number(id) && !name.startsWith('Port')).map(shortInterface);
    const rows: string[] = [];
    for (let index = 0; index < members.length; index += 4) rows.push(members.slice(index, index + 4).join(', '));
    print(ctx, `${pad(id, 5)}${pad(vlan.name ?? `VLAN${id.padStart(4, '0')}`, 33)}${pad('active', 10)}${rows[0] ?? ''}`, ...rows.slice(1).map((row) => `${' '.repeat(48)}${row}`));
  }
  for (const [id, name] of [[1002, 'fddi-default'], [1003, 'token-ring-default'], [1004, 'fddinet-default'], [1005, 'trnet-default']]) print(ctx, `${pad(id!, 5)}${pad(name!, 33)}act/unsup`);
});
add('s', 'vlan id <vlan:int(1-4094)>', (ctx) => { const vlan = cfgOf(ctx).vlans[ctx.args.vlan!]; print(ctx, vlan ? `${pad(ctx.args.vlan!, 5)}${pad(vlan.name ?? `VLAN${ctx.args.vlan!.padStart(4, '0')}`, 33)}active` : `VLAN id ${ctx.args.vlan} not found in current VLAN database`); });
add('s', 'interfaces trunk', (ctx) => {
  const trunks = logicalPorts(ctx).filter((name) => operOf(ctx, name)?.trunk);
  if (trunks.length === 0) return;
  const short = (name: string) => pad(shortInterface(name), 12);
  print(ctx, 'Port        Mode             Encapsulation  Status        Native vlan', ...trunks.map((name) => { const cfg = cfgOf(ctx).interfaces[name]!; return `${short(name)}${pad(cfg.mode === 'trunk' ? 'on' : cfg.mode === 'dynamic desirable' ? 'desirable' : 'auto', 17)}${pad(`${cfg.encapsulation || !ctx.device.platform.islCapable ? '' : 'n-'}${encapsulation(ctx, name) === 'dot1q' ? '802.1q' : 'isl'}`, 15)}${pad('trunking', 14)}${cfg.nativeVlan ?? 1}`; }));
  print(ctx, '', 'Port        Vlans allowed on trunk', ...trunks.map((name) => `${short(name)}${cfgOf(ctx).interfaces[name]!.allowedVlans ?? '1-4094'}`));
  print(ctx, '', 'Port        Vlans allowed and active in management domain', ...trunks.map((name) => `${short(name)}${activeVlans(ctx, name).join(',') || 'none'}`));
  print(ctx, '', 'Port        Vlans in spanning tree forwarding state and not pruned', ...trunks.map((name) => `${short(name)}${activeVlans(ctx, name).filter((vlan) => ['root', 'designated'].includes(ctx.net().l2.trees.get(vlan)?.roles[key(ctx.device.id, name)] ?? '')).join(',') || 'none'}`));
});
const switchport = (ctx: Ctx, name: string) => {
  const cfg = need(ctx, name);
  const oper = operOf(ctx, name);
  const vlanName = (vlan: number) => cfgOf(ctx).vlans[String(vlan)] ? cfgOf(ctx).vlans[String(vlan)]!.name ?? `VLAN${String(vlan).padStart(4, '0')}` : 'Inactive';
  print(ctx, `Name: ${shortInterface(name)}`, 'Switchport: Enabled', `Administrative Mode: ${cfg.mode === 'access' ? 'static access' : cfg.mode ?? 'dynamic auto'}`, `Operational Mode: ${!oper ? 'down' : oper.trunk ? 'trunk' : 'static access'}${bundled(ctx, name) ? ' (member of bundle)' : ''}`,
    `Administrative Trunking Encapsulation: ${cfg.encapsulation ?? (ctx.device.platform.islCapable ? 'negotiate' : 'dot1q')}`, `Operational Trunking Encapsulation: ${oper ? (oper.trunk ? oper.encapsulation : 'native') : 'down'}`, `Negotiation of Trunking: ${cfg.nonegotiate || cfg.mode === 'access' ? 'Off' : 'On'}`,
    `Access Mode VLAN: ${cfg.accessVlan ?? 1} (${vlanName(cfg.accessVlan ?? 1)})`, `Trunking Native Mode VLAN: ${cfg.nativeVlan ?? 1} (${vlanName(cfg.nativeVlan ?? 1)})`, `Voice VLAN: ${cfg.voiceVlan ?? 'none'}`, `Trunking VLANs Enabled: ${cfg.allowedVlans?.toUpperCase() ?? 'ALL'}`, '');
};
add('s', 'interfaces <name:iface> switchport', (ctx) => switchport(ctx, ctx.args.name!));
add('s', 'interfaces switchport', (ctx) => ports(ctx).filter((name) => !/^(Vlan|Loopback)/.test(name)).forEach((name) => switchport(ctx, name)));
add('s', 'interfaces status', (ctx) => {
  print(ctx, 'Port      Name               Status       Vlan       Duplex  Speed Type');
  for (const name of [...physical(ctx), ...ports(ctx).filter((item) => item.startsWith('Port-channel'))]) {
    const cfg = cfgOf(ctx).interfaces[name]!;
    const state = ctx.device.runtime.errDisabled[name] ? 'err-disabled' : cfg.shutdown ? 'disabled' : status(ctx, name).line === 'up' ? 'connected' : 'notconnect';
    print(ctx, `${pad(shortInterface(name), 10)}${pad((cfg.description ?? '').slice(0, 18), 19)}${pad(state, 13)}${pad(operOf(ctx, name)?.trunk ? 'trunk' : cfg.accessVlan ?? 1, 11)}${left(state === 'connected' ? 'a-full' : 'auto', 6)} ${left(state === 'connected' ? 'a-100' : 'auto', 6)} 10/100BaseTX`);
  }
});
add('s', 'interfaces status err-disabled', (ctx) => { print(ctx, 'Port      Name               Status       Reason'); for (const [name, reason] of Object.entries(ctx.device.runtime.errDisabled)) print(ctx, `${pad(shortInterface(name), 29)}${pad('err-disabled', 13)}${reason}`); });
const protocolOf = (mode: string) => (mode === 'on' ? '-' : mode === 'active' || mode === 'passive' ? 'LACP' : 'PAgP');
const groups = (ctx: Ctx) => ports(ctx).filter((name) => name.startsWith('Port-channel')).map((name) => ({ name, group: Number(name.slice(12)), members: physical(ctx).filter((port) => cfgOf(ctx).interfaces[port]!.channel?.group === Number(name.slice(12))) }));
add('s', 'etherchannel [<group:int(1-48)>] summary', (ctx) => {
  const list = groups(ctx).filter((item) => !ctx.args.group || item.group === Number(ctx.args.group));
  print(ctx, 'Flags:  D - down        P - bundled in port-channel', '        I - stand-alone s - suspended', '        R - Layer3      S - Layer2', '        U - in use', '', `Number of channel-groups in use: ${list.length}`, 'Group  Port-channel  Protocol    Ports', '------+-------------+-----------+-----------------------------------------------');
  for (const item of list) {
    const up = item.members.some((port) => bundled(ctx, port));
    const mode = item.members[0] && cfgOf(ctx).interfaces[item.members[0]]!.channel!.mode;
    print(ctx, `${pad(item.group, 7)}${pad(`Po${item.group}(S${up ? 'U' : 'D'})`, 14)}${pad(mode ? protocolOf(mode) : '-', 12)}${item.members.map((port) => `${shortInterface(port)}(${ctx.net().l2.bundle.get(key(ctx.device.id, port)) ?? 'D'})`).join('  ')}`);
  }
});
add('s', 'etherchannel [port-channel|detail]', (ctx) => { for (const item of groups(ctx)) print(ctx, `Group: ${item.group}`, `Port-channel: Po${item.group}`, `Protocol: ${item.members[0] ? protocolOf(cfgOf(ctx).interfaces[item.members[0]]!.channel!.mode) : '-'}`, 'Ports in the Port-channel:', ...item.members.map((port) => `  ${pad(shortInterface(port), 10)}${pad(cfgOf(ctx).interfaces[port]!.channel!.mode, 12)}${bundled(ctx, port) ? 'bundled' : 'not bundled'}`), ''); });

const ROLE = { root: ['Root', 'FWD'], designated: ['Desg', 'FWD'], blocked: ['Altn', 'BLK'], inconsistent: ['Desg', 'BKN*'] } as const;
function stpVlan(ctx: Ctx, vlan: number): void {
  const l2 = ctx.net().l2;
  const tree = l2.trees.get(vlan);
  if (!tree || !hasVlan(ctx.device, vlan)) { print(ctx, `Spanning tree instance(s) for vlan ${vlan} does not exist.`); return; }
  const rootId = tree.root[ctx.device.id]!;
  const root = ctx.state.devices[rootId]!;
  const rootPort = Object.entries(tree.roles).find(([id, role]) => role === 'root' && id.startsWith(`${ctx.device.id}|`))?.[0].split('|')[1];
  print(ctx, `VLAN${String(vlan).padStart(4, '0')}`, `  Spanning tree enabled protocol ${cfgOf(ctx).stp.mode ? 'rstp' : 'ieee'}`, `  Root ID    Priority    ${bridgePriority(root, vlan)}`, `             Address     ${root.mac}`,
    ...(rootId === ctx.device.id ? ['             This bridge is the root'] : [`             Cost        ${tree.cost[ctx.device.id]}`, ...(rootPort ? [`             Port        ${rootPort}`] : [])]), '             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '',
    `  Bridge ID  Priority    ${bridgePriority(ctx.device, vlan)}  (priority ${bridgePriority(ctx.device, vlan) - vlan} sys-id-ext ${vlan})`, `             Address     ${ctx.device.mac}`, '', 'Interface           Role Sts Cost      Prio.Nbr Type', '------------------- ---- --- --------- -------- --------------------------------');
  for (const link of l2.links) for (const [self, peer] of [[link.a, link.b], [link.b, link.a]] as const) {
    if (self.device !== ctx.device.id) continue;
    const oper = l2.oper.get(key(self.device, self.port));
    if (!oper || !(oper.trunk ? allows(oper, vlan) : oper.access === vlan)) continue;
    const role = tree.roles[key(self.device, self.port)] ?? (ctx.state.devices[peer.device]!.kind === 'switch' ? null : 'designated');
    if (!role) continue;
    const cfg = cfgOf(ctx).interfaces[self.port]!;
    const edge = !oper.trunk && (cfg.portfast === 'edge' || (cfgOf(ctx).stp.portfastDefault && cfg.portfast !== 'disable'));
    print(ctx, `${pad(shortInterface(self.port), 20)}${pad(ROLE[role][0], 5)}${pad(ROLE[role][1], 4)}${pad(link.cost, 10)}${pad(`128.${ports(ctx).indexOf(self.port) + 1}`, 9)}P2p${edge ? ' Edge' : ''}${role === 'inconsistent' ? ' *ROOT_Inc' : ''}`);
  }
  print(ctx, '');
}
add('s', 'spanning-tree', (ctx) => Object.keys(cfgOf(ctx).vlans).forEach((vlan) => stpVlan(ctx, Number(vlan))));
add('s', 'spanning-tree vlan <vlan:int(1-4094)> [root|bridge|detail]', (ctx) => stpVlan(ctx, Number(ctx.args.vlan)));
add('s', 'spanning-tree root', (ctx) => {
  print(ctx, 'Vlan                   Root ID          Cost    Root Port', '---------------- -------------------- --------- ------------');
  for (const vlan of Object.keys(cfgOf(ctx).vlans).map(Number)) { const tree = ctx.net().l2.trees.get(vlan)!; const root = ctx.state.devices[tree.root[ctx.device.id]!]!; const via = Object.entries(tree.roles).find(([id, role]) => role === 'root' && id.startsWith(`${ctx.device.id}|`)); print(ctx, `${pad(`VLAN${String(vlan).padStart(4, '0')}`, 17)}${pad(`${bridgePriority(root, vlan)} ${root.mac}`, 21)}${left(tree.cost[ctx.device.id]!, 9)}    ${via ? shortInterface(via[0].split('|')[1]!) : ''}`); }
});
add('s', 'spanning-tree summary', (ctx) => print(ctx, `Switch is in ${cfgOf(ctx).stp.mode ?? 'pvst'} mode`, `Root bridge for: ${Object.keys(cfgOf(ctx).vlans).filter((vlan) => ctx.net().l2.trees.get(Number(vlan))?.root[ctx.device.id] === ctx.device.id).map((vlan) => `VLAN${vlan.padStart(4, '0')}`).join(', ') || 'none'}`, `Portfast Default             is ${cfgOf(ctx).stp.portfastDefault ? 'enabled' : 'disabled'}`, `PortFast BPDU Guard Default  is ${cfgOf(ctx).stp.bpduguardDefault ? 'enabled' : 'disabled'}`));
add('s', 'spanning-tree inconsistentports', (ctx) => {
  const found = [...ctx.net().l2.trees.values()].flatMap((tree) => Object.entries(tree.roles).filter(([id, role]) => role === 'inconsistent' && id.startsWith(`${ctx.device.id}|`)).map(([id]) => `${pad(`VLAN${String(tree.vlan).padStart(4, '0')}`, 21)}${pad(id.split('|')[1]!, 27)}Root Inconsistent`));
  print(ctx, 'Name                 Interface                  Inconsistency', '-------------------- -------------------------- ------------------', ...found, '', `Number of inconsistent ports (segments) in the system : ${found.length}`);
});
add('s', 'spanning-tree interface <name:iface> [form=portfast|detail]', (ctx) => {
  const cfg = need(ctx, ctx.args.name!);
  if (ctx.args.form === 'portfast') { print(ctx, `Port ${ctx.args.name}: portfast ${cfg.portfast && cfg.portfast !== 'disable' ? 'enabled' : 'disabled'}`); return; }
  print(ctx, 'Vlan                Role Sts Cost', '------------------- ---- --- ---------');
  for (const [vlan, tree] of ctx.net().l2.trees) { const role = tree.roles[key(ctx.device.id, ctx.args.name!)]; if (role) print(ctx, `${pad(`VLAN${String(vlan).padStart(4, '0')}`, 20)}${pad(ROLE[role][0], 5)}${ROLE[role][1]}`); }
  print(ctx, `Portfast: ${cfg.portfast ?? 'default'}   Guard: ${cfg.guard ?? 'none'}   BPDU guard: ${cfg.bpduguard ?? 'default'}`);
});
const secured = (ctx: Ctx) => ports(ctx).filter((name) => cfgOf(ctx).interfaces[name]!.portSecurity?.enabled);
const macsOn = (ctx: Ctx, name: string) => [...new Set([...(cfgOf(ctx).interfaces[name]!.portSecurity?.macs ?? []), ...(ctx.device.runtime.secureMacs[name] ?? [])])];
const violation = (cfg: IfCfg) => { const text = cfg.portSecurity?.violation ?? 'shutdown'; return `${text[0]!.toUpperCase()}${text.slice(1)}`; };
add('s', 'port-security', (ctx) => {
  print(ctx, 'Secure Port  MaxSecureAddr  CurrentAddr  SecurityViolation  Security Action', '                (Count)       (Count)          (Count)', '---------------------------------------------------------------------------');
  for (const name of secured(ctx)) { const cfg = cfgOf(ctx).interfaces[name]!; print(ctx, `${left(shortInterface(name), 11)}${left(cfg.portSecurity!.maximum ?? 1, 15)}${left(macsOn(ctx, name).length, 13)}${left(ctx.device.runtime.violations[name] ?? 0, 19)}         ${violation(cfg)}`); }
});
add('s', 'port-security interface <name:iface>', (ctx) => {
  const name = ctx.args.name!;
  const cfg = need(ctx, name);
  const down = ctx.device.runtime.errDisabled[name];
  print(ctx, `Port Security              : ${cfg.portSecurity?.enabled ? 'Enabled' : 'Disabled'}`, `Port Status                : ${down ? 'Secure-shutdown' : status(ctx, name).line === 'up' ? 'Secure-up' : 'Secure-down'}`, `Violation Mode             : ${violation(cfg)}`, `Maximum MAC Addresses      : ${cfg.portSecurity?.maximum ?? 1}`, `Total MAC Addresses        : ${macsOn(ctx, name).length}`, `Configured MAC Addresses   : ${cfg.portSecurity?.macs?.length ?? 0}`, `Sticky MAC Addresses       : ${cfg.portSecurity?.sticky ? macsOn(ctx, name).length : 0}`, `Security Violation Count   : ${ctx.device.runtime.violations[name] ?? 0}`);
});
add('s', 'port-security address', (ctx) => { print(ctx, 'Vlan    Mac Address       Type                Ports'); for (const name of secured(ctx)) for (const mac of macsOn(ctx, name)) print(ctx, `${pad(cfgOf(ctx).interfaces[name]!.accessVlan ?? 1, 8)}${pad(mac, 18)}${pad('SecureDynamic', 20)}${shortInterface(name)}`); });
add('s', 'mac address-table', (ctx) => {
  print(ctx, '          Mac Address Table', '-------------------------------------------', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----');
  for (const link of ctx.net().l2.links) for (const [self, peer] of [[link.a, link.b], [link.b, link.a]] as const) if (self.device === ctx.device.id && ctx.state.devices[peer.device]!.kind !== 'switch') { const oper = operOf(ctx, self.port)!; print(ctx, `${pad(` ${oper.trunk ? oper.native : oper.access}`, 8)}${pad(macOf(ctx.state.devices[peer.device]!, peer.port), 18)}${pad('DYNAMIC', 12)}${shortInterface(self.port)}`); }
});

// ---------------------------------------------------------------- discovery protocols
interface Neighbour { local: string; device: DeviceState; port: string }
function discovered(ctx: Ctx, protocol: 'cdp' | 'lldp'): Neighbour[] {
  const speaks = (device: DeviceState, port: string, direction: 'send' | 'receive') => {
    if (device.kind !== 'router' && device.kind !== 'switch') return false;
    const cfg = device.config.interfaces[port]!;
    return protocol === 'cdp' ? !device.config.cdpDisabled && !cfg.cdpDisabled : Boolean(device.config.lldpRun) && !(direction === 'send' ? cfg.lldpNoTransmit : cfg.lldpNoReceive);
  };
  return physical(ctx).flatMap((local) => {
    const peer = peerOf(ctx.state, ctx.device.id, local);
    if (!peer || status(ctx, local).line !== 'up') return [];
    const device = ctx.state.devices[peer.device]!;
    return speaks(ctx.device, local, 'receive') && speaks(device, peer.port, 'send') ? [{ local, device, port: peer.port }] : [];
  });
}
const capability = (device: DeviceState) => (device.kind === 'router' ? 'R' : 'S');
add('rs', 'cdp', (ctx) => print(ctx, ...(cfgOf(ctx).cdpDisabled ? ['% CDP is not enabled'] : ['Global CDP information:', '        Sending CDP packets every 60 seconds', '        Sending a holdtime value of 180 seconds', '        Sending CDPv2 advertisements is  enabled'])));
add('rs', 'cdp interface [<name:iface>]', (ctx) => { if (cfgOf(ctx).cdpDisabled) { print(ctx, '% CDP is not enabled'); return; } for (const name of ctx.args.name ? [ctx.args.name] : physical(ctx)) if (!need(ctx, name).cdpDisabled) { const state = status(ctx, name); print(ctx, `${name} is ${state.line}, line protocol is ${state.protocol}`, '  Encapsulation ARPA', '  Sending CDP packets every 60 seconds', '  Holdtime is 180 seconds'); } });
add('rs', 'cdp neighbors', (ctx) => { if (cfgOf(ctx).cdpDisabled) { print(ctx, '% CDP is not enabled'); return; } print(ctx, 'Capability Codes: R - Router, S - Switch, H - Host', '', 'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID', ...discovered(ctx, 'cdp').map((item) => `${pad(item.device.config.hostname, 17)}${pad(shortInterface(item.local).replace(/^(\D+)/, '$1 '), 18)}${pad('152', 11)}${pad(capability(item.device), 12)}${pad('SIM', 10)}${shortInterface(item.port).replace(/^(\D+)/, '$1 ')}`)); });
const detail = (ctx: Ctx, protocol: 'cdp' | 'lldp') => { for (const item of discovered(ctx, protocol)) print(ctx, '-------------------------', `${protocol === 'cdp' ? 'Device ID' : 'System Name'}: ${item.device.config.hostname}`, ...(item.device.config.interfaces[item.port]!.ip ? ['Entry address(es):', `  IP address: ${item.device.config.interfaces[item.port]!.ip!.address}`] : []), `Platform: simulated ${item.device.kind},  Capabilities: ${item.device.kind === 'router' ? 'Router' : 'Switch'}`, `Interface: ${item.local},  Port ID (outgoing port): ${item.port}`); };
add('rs', 'cdp neighbors detail', (ctx) => detail(ctx, 'cdp'));
add('rs', 'lldp', (ctx) => print(ctx, ...(cfgOf(ctx).lldpRun ? ['Global LLDP Information:', '    Status: ACTIVE', '    LLDP advertisements are sent every 30 seconds', '    LLDP hold time advertised is 120 seconds'] : ['% LLDP is not enabled'])));
add('rs', 'lldp interface [<name:iface>]', (ctx) => { if (!cfgOf(ctx).lldpRun) { print(ctx, '% LLDP is not enabled'); return; } for (const name of ctx.args.name ? [ctx.args.name] : physical(ctx)) { const cfg = need(ctx, name); print(ctx, '', `${name}:`, `    Tx: ${cfg.lldpNoTransmit ? 'disabled' : 'enabled'}`, `    Rx: ${cfg.lldpNoReceive ? 'disabled' : 'enabled'}`, `    Tx state: ${status(ctx, name).line === 'up' && !cfg.lldpNoTransmit ? 'IDLE' : 'INIT'}`, `    Rx state: ${status(ctx, name).line === 'up' && !cfg.lldpNoReceive ? 'WAIT FOR FRAME' : 'WAIT PORT OPER'}`); } });
add('rs', 'lldp neighbors', (ctx) => { if (!cfgOf(ctx).lldpRun) { print(ctx, '% LLDP is not enabled'); return; } const list = discovered(ctx, 'lldp'); print(ctx, 'Capability codes:', '    (R) Router, (B) Bridge', '', 'Device ID           Local Intf     Hold-time  Capability      Port ID', ...list.map((item) => `${pad(item.device.config.hostname, 20)}${pad(shortInterface(item.local), 15)}${pad('120', 11)}${pad(item.device.kind === 'router' ? 'R' : 'B', 16)}${shortInterface(item.port)}`), '', `Total entries displayed: ${list.length}`); });
add('rs', 'lldp neighbors detail', (ctx) => detail(ctx, 'lldp'));

// ---------------------------------------------------------------- routing
const code = (route: Route) => ({ C: 'C', L: 'L', S: 'S', O: 'O', 'O IA': 'O IA', 'O E2': 'O E2' })[route.source];
function routeLines(ctx: Ctx, table: Route[], filter: (route: Route) => boolean): void {
  const gateway = table.find((route) => route.prefix === '0.0.0.0/0');
  print(ctx, 'Codes: L - local, C - connected, S - static, O - OSPF, IA - OSPF inter area', '       E2 - OSPF external type 2, * - candidate default', '', gateway ? `Gateway of last resort is ${gateway.hops[0]!.address ?? '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', '');
  const major = (route: Route) => { const { network, length } = splitPrefix(route.prefix); const first = Math.floor(network / 2 ** 24); const classful = first < 128 ? 8 : first < 192 ? 16 : 24; return length === 0 || length <= classful ? null : `${formatIp(networkOf(network, classful))}/${classful}`; };
  let heading: string | null = null;
  for (const route of table.filter(filter)) {
    const group = major(route);
    if (group && group !== heading) { const members = table.filter((item) => major(item) === group); print(ctx, `      ${group} is ${new Set(members.map((item) => item.prefix.split('/')[1])).size > 1 ? 'variably ' : ''}subnetted, ${members.length} subnets`); heading = group; }
    const name = pad(`${code(route)}${route.prefix === '0.0.0.0/0' ? '*' : ''}`, 9);
    if (route.source === 'C' || route.source === 'L') print(ctx, `${name}${route.prefix} is directly connected, ${route.hops[0]!.port}`);
    else route.hops.forEach((hop, index) => print(ctx, `${index === 0 ? `${name}${route.prefix}` : ' '.repeat(9 + route.prefix.length)} ${hop.address ? `[${route.distance}/${route.metric}] via ${hop.address}${route.source.startsWith('O') ? `, 00:05:12, ${hop.port}` : ''}` : `is directly connected, ${hop.port}`}`));
  }
}
const rib = (ctx: Ctx) => ctx.net().rib[ctx.device.id]!;
add('rs', 'ip route', (ctx) => routeLines(ctx, rib(ctx), () => true));
add('rs', 'ip route source=static|connected|ospf', (ctx) => routeLines(ctx, rib(ctx), (route) => route.source.startsWith({ static: 'S', connected: 'C', ospf: 'O' }[ctx.args.source as 'static']!)));
add('rs', 'ip route <address:ip>', (ctx) => {
  const route = lookup(rib(ctx), ip(ctx.args.address!), true);
  if (!route) { print(ctx, '% Network not in table'); return; }
  print(ctx, `Routing entry for ${route.prefix}`, `  Known via "${route.source.startsWith('O') ? `ospf ${Object.keys(cfgOf(ctx).ospf)[0]}` : route.source === 'S' ? 'static' : 'connected'}", distance ${route.distance}, metric ${route.metric}`, '  Routing Descriptor Blocks:', ...route.hops.map((hop) => `  * ${hop.address ? `${hop.address}, via ` : 'directly connected, via '}${hop.port}`));
});
add('rs', 'ip protocols', (ctx) => {
  for (const [process, ospf] of Object.entries(cfgOf(ctx).ospf)) {
    const mine = ctx.net().ospf.filter((item) => item.device === ctx.device.id && item.process === process);
    print(ctx, `Routing Protocol is "ospf ${process}"`, `  Router ID ${ctx.device.runtime.ospfRid[process] ?? 'not assigned'}`, `  Number of areas in this router is ${new Set(mine.map((item) => item.area)).size}`, '  Routing for Networks:', ...ospf.networks.map((item) => `    ${item.address} ${item.wildcard} area ${item.area}`), '  Routing on Interfaces Configured Explicitly:', ...Object.entries(cfgOf(ctx).interfaces).filter(([, cfg]) => String(cfg.ospf?.process) === process).map(([name, cfg]) => `    ${name} (Area ${cfg.ospf!.area})`), '  Passive Interface(s):', ...mine.filter((item) => item.passive).map((item) => `    ${item.port}`), ...(ospf.defaultOriginate ? ['  It is an autonomous system boundary router', '  Redistributing External Routes from: default-information originate'] : []), '  Distance: (default is 110)', '');
  }
});
const myOspf = (ctx: Ctx, process?: string) => ctx.net().ospf.filter((item) => item.device === ctx.device.id && (!process || item.process === process));
add('r', 'ip ospf [<process:int(1-65535)>]', (ctx) => { for (const process of Object.keys(cfgOf(ctx).ospf)) if (!ctx.args.process || ctx.args.process === process) { const areas = [...new Set(myOspf(ctx, process).map((item) => item.area))].sort((a, b) => a - b); print(ctx, ` Routing Process "ospf ${process}" with ID ${ctx.device.runtime.ospfRid[process] ?? '0.0.0.0'}`, ...(areas.length > 1 ? [' It is an area border router'] : []), ...(cfgOf(ctx).ospf[process]!.defaultOriginate ? [' It is an autonomous system boundary router'] : []), ` Number of areas in this router is ${areas.length}`, ...areas.flatMap((area) => [`    Area ${area === 0 ? 'BACKBONE(0)' : area}`, `        Number of interfaces in this area is ${myOspf(ctx, process).filter((item) => item.area === area).length}`])); } });
add('r', 'ip ospf neighbor', (ctx) => {
  print(ctx, '', 'Neighbor ID     Pri   State           Dead Time   Address         Interface');
  for (const item of ctx.net().neighbors.filter((neighbor) => neighbor.local.device === ctx.device.id)) print(ctx, `${pad(ctx.state.devices[item.remote.device]!.runtime.ospfRid[item.remote.process]!, 16)}${left(item.local.network === 'BROADCAST' ? item.remote.priority : 0, 3)}   ${pad(item.role === '-' ? 'FULL/  -' : `${item.state}/${item.role}`, 16)}${pad('00:00:36', 12)}${pad(item.remote.address, 16)}${item.local.port}`);
});
const ospfState = (ctx: Ctx, item: OspfInterface) => (item.network === 'LOOPBACK' ? 'LOOP' : item.network === 'POINT_TO_POINT' ? 'P2P' : item.passive ? 'DR' : ctx.device.runtime.ospfRole[item.port] ?? 'WAITING');
const peersOn = (ctx: Ctx, item: OspfInterface) => ctx.net().neighbors.filter((neighbor) => neighbor.local.device === item.device && neighbor.local.port === item.port);
add('r', 'ip ospf interface brief', (ctx) => { print(ctx, 'Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C', ...myOspf(ctx).map((item) => { const peers = peersOn(ctx, item); return `${pad(shortInterface(item.port), 13)}${pad(item.process, 6)}${pad(item.area, 16)}${pad(`${item.address}/${maskBits(item.mask)}`, 19)}${pad(item.cost, 6)}${pad(ospfState(ctx, item) === 'DROTHER' ? 'DROTH' : ospfState(ctx, item), 6)}${peers.filter((peer) => peer.state === 'FULL').length}/${peers.length}`; })); });
add('r', 'ip ospf interface [<name:iface>]', (ctx) => {
  for (const item of myOspf(ctx).filter((entry) => !ctx.args.name || entry.port === ctx.args.name)) {
    const peers = peersOn(ctx, item);
    const holder = (role: string) => ctx.device.runtime.ospfRole[item.port] === role ? { id: ctx.device.runtime.ospfRid[item.process]!, address: item.address } : peers.filter((peer) => peer.role === role).map((peer) => ({ id: ctx.state.devices[peer.remote.device]!.runtime.ospfRid[peer.remote.process]!, address: peer.remote.address }))[0];
    const [dr, bdr] = [holder('DR'), holder('BDR')];
    print(ctx, `${item.port} is ${status(ctx, item.port).line}, line protocol is up`, `  Internet Address ${item.address}/${maskBits(item.mask)}, Area ${item.area}`, `  Process ID ${item.process}, Router ID ${ctx.device.runtime.ospfRid[item.process]}, Network Type ${item.network}, Cost: ${item.cost}`, `  Transmit Delay is 1 sec, State ${ospfState(ctx, item)}, Priority ${item.priority}`);
    if (item.network === 'BROADCAST') print(ctx, dr ? `  Designated Router (ID) ${dr.id}, Interface address ${dr.address}` : '  No designated router on this network', bdr ? `  Backup Designated router (ID) ${bdr.id}, Interface address ${bdr.address}` : '  No backup designated router on this network');
    print(ctx, `  Timer intervals configured, Hello ${item.hello}, Dead ${item.dead}, Wait ${item.dead}, Retransmit 5`, ...(item.passive ? ['    No Hellos (Passive interface)'] : []), `  Neighbor Count is ${peers.length}, Adjacent neighbor count is ${peers.filter((peer) => peer.state === 'FULL').length}`);
  }
});
add('rs', 'ipv6 interface brief', (ctx) => { for (const name of ports(ctx)) { const state = status(ctx, name); print(ctx, `${pad(name, 23)}[${state.line}/${state.protocol.split(' ')[0]}]`); const list = addresses6(ctx.device, name); if (list.length === 0) print(ctx, '    unassigned'); for (const item of [...list].sort((a, b) => Number(b.linkLocal) - Number(a.linkLocal))) print(ctx, `    ${formatIp6(item.address)}`); } });
add('rs', 'ipv6 interface <name:iface>', (ctx) => { const state = status(ctx, ctx.args.name!); const list = addresses6(ctx.device, ctx.args.name!); print(ctx, `${ctx.args.name} is ${state.line}, line protocol is ${state.protocol}`, ...(list.length ? ['  IPv6 is enabled', ...list.filter((item) => item.linkLocal).map((item) => `  link-local address is ${formatIp6(item.address)}`), '  Global unicast address(es):', ...list.filter((item) => !item.linkLocal).map((item) => `    ${formatIp6(item.address)}/${item.length}`)] : ['  IPv6 is disabled'])); });
add('rs', 'ipv6 route', (ctx) => { const table = ctx.net().rib6[ctx.device.id]!; print(ctx, `IPv6 Routing Table - default - ${table.length} entries`, 'Codes: C - Connected, L - Local, S - Static'); for (const route of table) print(ctx, `${pad(route.source, 4)}${route.prefix} [${route.distance}/${route.metric}]`, `     via ${route.hops[0]!.address ? `${route.hops[0]!.address}` : `${route.hops[0]!.port}, ${route.source === 'L' ? 'receive' : 'directly connected'}`}`); if (!cfgOf(ctx).ipv6Routing) print(ctx, '% IPv6 unicast routing is not enabled: this device does not forward IPv6 packets'); });

// ---------------------------------------------------------------- services
add('r', 'ip dhcp binding', (ctx) => print(ctx, 'Bindings from all pools not associated with VRF:', 'IP address          Client-ID/              Lease expiration        Type', '                    Hardware address', ...ctx.device.runtime.dhcpBindings.map((item) => `${pad(item.address, 20)}${pad(ctx.state.devices[item.client]!.mac, 24)}${pad('Jan 06 2026 10:15 AM', 24)}Automatic`)));
add('r', 'ip dhcp pool [<name:word>]', (ctx) => { for (const [name, pool] of Object.entries(cfgOf(ctx).dhcpPools)) if (!ctx.args.name || ctx.args.name === name) print(ctx, `Pool ${name} :`, ` Network                        : ${pool.network ? prefixText(pool.network.address, pool.network.mask) : 'not set'}`, ` Default router                 : ${pool.defaultRouters?.join(' ') ?? 'not set'}`, ` DNS server                     : ${pool.dnsServers?.join(' ') ?? 'not set'}`, ` Total addresses                : ${pool.network ? 2 ** (32 - maskBits(pool.network.mask)) - 2 : 0}`, ` Leased addresses               : ${ctx.device.runtime.dhcpBindings.filter((item) => item.pool === name).length}`); });
add('r', 'ip nat translations', (ctx) => { print(ctx, 'Pro Inside global      Inside local       Outside local      Outside global', ...cfgOf(ctx).natStatic.map((item) => `--- ${pad(item.global, 19)}${pad(item.local, 19)}${pad('---', 19)}---`), ...ctx.device.runtime.natTranslations.map((item) => `${pad(item.protocol, 4)}${pad(item.insideGlobal, 19)}${pad(item.insideLocal, 19)}${pad(item.outside, 19)}${item.outside}`)); });
add('r', 'ip nat statistics', (ctx) => { const side = (value: string) => ports(ctx).filter((name) => cfgOf(ctx).interfaces[name]!.nat === value).join(', ') || 'none'; print(ctx, `Total active translations: ${cfgOf(ctx).natStatic.length + ctx.device.runtime.natTranslations.length} (${cfgOf(ctx).natStatic.length} static, ${ctx.device.runtime.natTranslations.length} dynamic)`, `Outside interfaces: ${side('outside')}`, `Inside interfaces: ${side('inside')}`, 'Dynamic mappings:', ...cfgOf(ctx).natDynamic.map((item) => `  access-list ${item.acl} ${item.interface ? `interface ${item.interface}` : `pool ${item.pool}`}${item.overload ? ' overload' : ''}`)); });
const lists = (ctx: Ctx) => { for (const [id, acl] of Object.entries(cfgOf(ctx).acls)) if (!ctx.args.id || ctx.args.id === id) print(ctx, `${acl.kind === 'standard' ? 'Standard' : 'Extended'} IP access list ${id}`, ...acl.entries.map((entry) => `    ${entry.sequence} ${formatAce(acl.kind, entry).replace(/(\d+\.\d+\.\d+\.\d+) (\d+\.\d+\.\d+\.\d+)$/, acl.kind === 'standard' ? '$1, wildcard bits $2' : '$1 $2')}`)); };
add('rs', 'access-lists [<id:word>]', lists);
add('rs', 'ip access-lists [<id:word>]', lists);
add('rs', 'ntp status', (ctx) => { const ntp = ntpStatus(ctx.state, ctx.net(), ctx.device.id); print(ctx, ntp.synchronized ? `Clock is synchronized, stratum ${ntp.stratum}, reference is ${ntp.reference}` : 'Clock is unsynchronized, stratum 16, no reference clock', 'nominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**18', ...(ntp.synchronized ? [] : [`% ${ntp.reason}`])); });
add('rs', 'ntp associations [form=detail]', (ctx) => {
  const ntp = ntpStatus(ctx.state, ctx.net(), ctx.device.id);
  if (ctx.args.form) { for (const item of ntp.associations) print(ctx, `${item.address} configured, ${item.authenticated ? 'authenticated, ' : item.key ? 'authentication failed or not enabled, ' : ''}${item.selected ? 'our_master, sane, valid' : 'insane, invalid'}, stratum ${item.stratum}`); return; }
  print(ctx, '  address         ref clock       st   when   poll reach  delay  offset   disp', ...ntp.associations.map((item) => `${item.selected ? '*' : ' '}~${pad(item.address, 16)}${pad(item.reference, 16)}${left(item.stratum, 2)}     12     64   ${item.stratum < 16 ? '377' : '  0'}  1.000   0.000  2.000`), ' * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured');
});
add('rs', 'ip ssh', (ctx) => { const modulus = ctx.device.runtime.rsaModulus; print(ctx, modulus ? `SSH Enabled - version ${cfgOf(ctx).sshVersion === 2 ? '2.0' : cfgOf(ctx).sshVersion === 1 ? '1.5' : modulus >= 768 ? '1.99' : '1.5'}` : 'SSH Disabled - version 1.99', ...(modulus ? [] : ['%Please create RSA keys to enable SSH (and of atleast 768 bits for SSH v2).']), `Authentication timeout: ${cfgOf(ctx).sshTimeout ?? 120} secs; Authentication retries: ${cfgOf(ctx).sshRetries ?? 3}`); });
add('rs', 'ssh', (ctx) => print(ctx, '%No SSHv2 server connections running.'));
add('rs', 'crypto key mypubkey rsa', (ctx) => print(ctx, ...(ctx.device.runtime.rsaModulus ? [`Key name: ${cfgOf(ctx).hostname}.${cfgOf(ctx).domainName}`, ' Usage: General Purpose Key', ` Modulus: ${ctx.device.runtime.rsaModulus} bits`, ` Key Data (simulated): ${type5(cfgOf(ctx).hostname, 'rsa').slice(3)}`] : [])), ['exec']);
add('rs', 'line [vty|console]', (ctx) => { print(ctx, '   Line        Exec timeout   Transport input     Login'); for (const [name, line] of Object.entries(cfgOf(ctx).lines)) print(ctx, `   ${pad(name, 12)}${pad(line.execTimeout ? (line.execTimeout.minutes + line.execTimeout.seconds === 0 ? 'never' : `${line.execTimeout.minutes}m ${line.execTimeout.seconds}s`) : '10m 0s', 15)}${pad(name.startsWith('con') ? '-' : (line.transportInput ?? ['telnet', 'ssh']).join(' '), 20)}${cfgOf(ctx).aaaNewModel ? `aaa ${line.loginList ?? 'default'}` : line.login ?? 'password'}`); });
add('rs', 'arp', (ctx) => { print(ctx, 'Protocol  Address          Age (min)  Hardware Addr   Type   Interface'); for (const name of ports(ctx)) if (cfgOf(ctx).interfaces[name]!.ip && status(ctx, name).line === 'up' && !name.startsWith('Loopback')) for (const end of broadcastDomain(ctx.state, ctx.net().l2, ctx.device.id, name)) { const other = ctx.state.devices[end.device]!; const address = other.config.interfaces[end.port]?.ip?.address ?? other.runtime.lease?.address ?? other.host?.address; if (address && parseIp(address) !== null) print(ctx, `Internet  ${pad(address, 17)}${left(5, 9)}  ${pad(macOf(other, end.port), 16)}ARPA   ${name}`); } });
export const summaries = { inverseMask, interfaceCost };
