import { createHash } from 'crypto';
import { formatAce } from './acl';
import { compareInterfaces } from './interfaces';
import { maskText } from './l3';
import { Config, DeviceState, IfCfg, LineCfg } from './types';

/** Cisco type 7 encoding: reversible obfuscation, used only for display. */
export function type7(text: string): string {
  const table = 'dsfd;kfoA,.iyewrkldJKDHSUBsgvca69834ncxv9873254k;fg87';
  return `08${[...text].map((character, index) => (character.charCodeAt(0) ^ table.charCodeAt((8 + index) % table.length)).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}
export function type5(text: string, salt: string): string {
  const hash = createHash('sha256').update(`${salt}:${text}`).digest('base64').replace(/[+=]/g, '.');
  return `$1$${hash.slice(0, 4)}$${hash.slice(4, 26)}`;
}

export function interfaceLines(name: string, cfg: IfCfg, kind: string): string[] {
  const lines: string[] = [];
  const add = (condition: unknown, text: string) => { if (condition) lines.push(` ${text}`); };
  add(cfg.description, `description ${cfg.description}`);
  add(cfg.accessVlan, `switchport access vlan ${cfg.accessVlan}`);
  add(cfg.encapsulation, `switchport trunk encapsulation ${cfg.encapsulation}`);
  add(cfg.nativeVlan, `switchport trunk native vlan ${cfg.nativeVlan}`);
  add(cfg.allowedVlans, `switchport trunk allowed vlan ${cfg.allowedVlans}`);
  add(cfg.mode, `switchport mode ${cfg.mode}`);
  add(cfg.voiceVlan, `switchport voice vlan ${cfg.voiceVlan}`);
  add(cfg.nonegotiate, 'switchport nonegotiate');
  const security = cfg.portSecurity;
  if (security) {
    add(security.maximum, `switchport port-security maximum ${security.maximum}`);
    add(security.violation, `switchport port-security violation ${security.violation}`);
    add(security.sticky, 'switchport port-security mac-address sticky');
    for (const mac of security.macs ?? []) lines.push(` switchport port-security mac-address ${mac}`);
    add(security.enabled, 'switchport port-security');
  }
  if (kind === 'router' || /^Vlan/.test(name)) lines.push(cfg.ip ? ` ip address ${cfg.ip.address} ${cfg.ip.mask}` : ' no ip address');
  add(cfg.aclIn, `ip access-group ${cfg.aclIn} in`);
  add(cfg.aclOut, `ip access-group ${cfg.aclOut} out`);
  for (const helper of cfg.helpers ?? []) lines.push(` ip helper-address ${helper}`);
  add(cfg.nat, `ip nat ${cfg.nat}`);
  add(cfg.ospfCost, `ip ospf cost ${cfg.ospfCost}`);
  add(cfg.ospfHello, `ip ospf hello-interval ${cfg.ospfHello}`);
  add(cfg.ospfDead, `ip ospf dead-interval ${cfg.ospfDead}`);
  add(cfg.ospfPriority !== undefined, `ip ospf priority ${cfg.ospfPriority}`);
  if (cfg.ospf) lines.push(` ip ospf ${cfg.ospf.process} area ${cfg.ospf.area}`);
  for (const address of cfg.ip6 ?? []) lines.push(` ipv6 address ${/^FE[89AB]/i.test(address) ? `${address.split('/')[0]} link-local` : address}`);
  add(cfg.bandwidth, `bandwidth ${cfg.bandwidth}`);
  add(cfg.clockRate, `clock rate ${cfg.clockRate}`);
  add(cfg.channelProtocol, `channel-protocol ${cfg.channelProtocol}`);
  if (cfg.channel) lines.push(` channel-group ${cfg.channel.group} mode ${cfg.channel.mode}`);
  add(cfg.portfast, `spanning-tree portfast${cfg.portfast === 'edge' ? '' : ` ${cfg.portfast}`}`);
  add(cfg.bpduguard, `spanning-tree bpduguard ${cfg.bpduguard}`);
  add(cfg.guard, `spanning-tree guard ${cfg.guard}`);
  add(cfg.cdpDisabled, 'no cdp enable');
  add(cfg.lldpNoTransmit, 'no lldp transmit');
  add(cfg.lldpNoReceive, 'no lldp receive');
  add(cfg.shutdown, 'shutdown');
  return [`interface ${name}`, ...lines];
}

function lineLines(cfg: LineCfg, encrypt: boolean): string[] {
  const lines: string[] = [];
  if (cfg.execTimeout) lines.push(` exec-timeout ${cfg.execTimeout.minutes} ${cfg.execTimeout.seconds}`);
  if (cfg.privilege !== undefined) lines.push(` privilege level ${cfg.privilege}`);
  if (cfg.aclIn) lines.push(` access-class ${cfg.aclIn} in`);
  if (cfg.password) lines.push(` password ${encrypt ? `7 ${type7(cfg.password)}` : cfg.password}`);
  if (cfg.loggingSynchronous) lines.push(' logging synchronous');
  if (cfg.login === 'local') lines.push(' login local');
  if (cfg.login === 'none') lines.push(' no login');
  if (cfg.login === 'authentication' && cfg.loginList) lines.push(` login authentication ${cfg.loginList}`);
  if (cfg.transportInput) lines.push(` transport input ${cfg.transportInput.join(' ')}`);
  return lines;
}

export const lineOrder = (name: string) => (name.startsWith('con') ? 0 : name.startsWith('aux') ? 1 : 2 + Number(name.split(' ')[1]));

export function renderConfig(device: DeviceState, cfg: Config): string[] {
  const out: string[] = ['!', 'version 15.2'];
  const block = (...lines: string[]) => { if (lines.length > 0) out.push(...lines, '!'); };
  out.push(cfg.passwordEncryption ? 'service password-encryption' : 'no service password-encryption', '!', `hostname ${cfg.hostname}`, '!');
  if (cfg.enableSecret) out.push(`enable secret 5 ${type5(cfg.enableSecret, cfg.hostname)}`);
  if (cfg.enablePassword) out.push(`enable password ${cfg.passwordEncryption ? `7 ${type7(cfg.enablePassword)}` : cfg.enablePassword}`);
  for (const [name, user] of Object.entries(cfg.users ?? {})) out.push(`username ${name}${user.privilege !== undefined ? ` privilege ${user.privilege}` : ''} ${user.secret ? `secret 5 ${type5(user.secret, name)}` : `password ${cfg.passwordEncryption ? `7 ${type7(user.password ?? '')}` : `0 ${user.password ?? ''}`}`}`);
  if (cfg.aaaNewModel) out.push('aaa new-model');
  for (const [name, methods] of Object.entries(cfg.aaaLogin ?? {})) out.push(`aaa authentication login ${name} ${methods.join(' ')}`);
  if (cfg.noIpRouting) out.push('no ip routing');
  if (cfg.noDomainLookup) out.push('no ip domain-lookup');
  if (cfg.domainName) out.push(`ip domain-name ${cfg.domainName}`);
  for (const server of cfg.nameServers ?? []) out.push(`ip name-server ${server}`);
  for (const [name, address] of Object.entries(cfg.hosts ?? {})) out.push(`ip host ${name} ${address}`);
  for (const range of cfg.dhcpExcluded) out.push(`ip dhcp excluded-address ${range.from}${range.to !== range.from ? ` ${range.to}` : ''}`);
  for (const [name, pool] of Object.entries(cfg.dhcpPools)) {
    block(`ip dhcp pool ${name}`, ...[
      pool.network && ` network ${pool.network.address} ${pool.network.mask}`, pool.defaultRouters && ` default-router ${pool.defaultRouters.join(' ')}`,
      pool.dnsServers && ` dns-server ${pool.dnsServers.join(' ')}`, pool.netbiosServers && ` netbios-name-server ${pool.netbiosServers.join(' ')}`,
      pool.domainName && ` domain-name ${pool.domainName}`, pool.lease && ` lease ${pool.lease}`,
    ].filter((line): line is string => Boolean(line)));
  }
  if (cfg.sshVersion) out.push(`ip ssh version ${cfg.sshVersion}`);
  if (cfg.sshTimeout) out.push(`ip ssh time-out ${cfg.sshTimeout}`);
  if (cfg.sshRetries !== undefined) out.push(`ip ssh authentication-retries ${cfg.sshRetries}`);
  if (cfg.ipv6Routing) out.push('ipv6 unicast-routing');
  if (cfg.cdpDisabled) out.push('no cdp run');
  if (cfg.lldpRun) out.push('lldp run');
  if (device.kind === 'switch') {
    out.push('!', `spanning-tree mode ${cfg.stp.mode ?? 'pvst'}`);
    if (cfg.stp.portfastDefault) out.push('spanning-tree portfast default');
    if (cfg.stp.bpduguardDefault) out.push('spanning-tree portfast bpduguard default');
    for (const [vlan, priority] of Object.entries(cfg.stp.priority ?? {})) out.push(`spanning-tree vlan ${vlan} priority ${priority}`);
    out.push('!');
    for (const [id, vlan] of Object.entries(cfg.vlans)) if (id !== '1') block(`vlan ${id}`, ...(vlan.name ? [` name ${vlan.name}`] : []));
  } else out.push('!');
  for (const name of Object.keys(cfg.interfaces).sort(compareInterfaces)) block(...interfaceLines(name, cfg.interfaces[name]!, device.kind));
  for (const [process, ospf] of Object.entries(cfg.ospf)) {
    block(`router ospf ${process}`, ...(ospf.routerId ? [` router-id ${ospf.routerId}`] : []), ...(ospf.passiveDefault ? [' passive-interface default'] : []),
      ...(ospf.passive ?? []).map((port) => ` passive-interface ${port}`), ...(ospf.active ?? []).map((port) => ` no passive-interface ${port}`),
      ...ospf.networks.map((item) => ` network ${item.address} ${item.wildcard} area ${item.area}`),
      ...(ospf.defaultOriginate ? [` default-information originate${ospf.defaultOriginate === 'always' ? ' always' : ''}`] : []));
  }
  if (cfg.defaultGateway) out.push(`ip default-gateway ${cfg.defaultGateway}`);
  if (cfg.dnsServer) out.push('ip dns server');
  for (const [name, pool] of Object.entries(cfg.natPools)) out.push(`ip nat pool ${name} ${pool.start} ${pool.end} netmask ${pool.mask}`);
  for (const rule of cfg.natDynamic) out.push(`ip nat inside source list ${rule.acl} ${rule.interface ? `interface ${rule.interface}` : `pool ${rule.pool}`}${rule.overload ? ' overload' : ''}`);
  for (const rule of cfg.natStatic) out.push(`ip nat inside source static ${rule.local} ${rule.global}`);
  for (const route of cfg.routes) out.push(`ip route ${route.prefix.split('/')[0]} ${maskText(route.prefix)}${route.exitInterface ? ` ${route.exitInterface}` : ''}${route.nextHop ? ` ${route.nextHop}` : ''}${route.distance ? ` ${route.distance}` : ''}`);
  for (const route of cfg.routes6) out.push(`ipv6 route ${route.prefix}${route.exitInterface ? ` ${route.exitInterface}` : ''}${route.nextHop ? ` ${route.nextHop}` : ''}${route.distance ? ` ${route.distance}` : ''}`);
  out.push('!');
  for (const [id, acl] of Object.entries(cfg.acls)) {
    if (acl.kind === 'standard' && /^\d+$/.test(id)) out.push(...acl.entries.map((entry) => `access-list ${id} ${formatAce(acl.kind, entry)}`));
    else block(`ip access-list ${acl.kind} ${id}`, ...acl.entries.map((entry) => ` ${entry.sequence} ${formatAce(acl.kind, entry)}`));
  }
  const ntp = cfg.ntp;
  for (const [id, value] of Object.entries(ntp.keys ?? {})) out.push(`ntp authentication-key ${id} md5 ${type7(value)} 7`);
  if (ntp.authenticate) out.push('ntp authenticate');
  for (const id of ntp.trusted ?? []) out.push(`ntp trusted-key ${id}`);
  if (ntp.master) out.push(`ntp master ${ntp.master}`);
  for (const server of ntp.servers ?? []) out.push(`ntp server ${server.address}${server.key ? ` key ${server.key}` : ''}${server.prefer ? ' prefer' : ''}`);
  out.push('!');
  const names = Object.keys(cfg.lines).sort((a, b) => lineOrder(a) - lineOrder(b));
  for (let index = 0; index < names.length; index += 1) {
    const name = names[index]!;
    const text = lineLines(cfg.lines[name]!, Boolean(cfg.passwordEncryption));
    let last = index;
    if (name.startsWith('vty')) while (names[last + 1] && lineLines(cfg.lines[names[last + 1]!]!, Boolean(cfg.passwordEncryption)).join() === text.join() && names[last + 1] !== 'vty 5') last += 1;
    out.push(last > index ? `line ${name} ${names[last]!.split(' ')[1]}` : `line ${name}`, ...text);
    index = last;
  }
  out.push('!', 'end');
  return out;
}
