import { aclKind, parseAce } from '../acl';
import { canonicalInterface, expandRange, isSerial, isVirtual, shortInterface } from '../interfaces';
import { formatIp, formatIp6, formatVlanList, inverseMask, ip, isLinkLocal, lengthToMask, maskLength, network6, networkOf, parseIp6, parsePrefix6, parseVlanList, prefixText } from '../ip';
import { bridgePriority, peerOf } from '../l2';
import { macOf } from '../l3';
import { ChannelMode, Config, DhcpPool, IfCfg, LineCfg, OspfCfg, StaticRoute, SwitchportMode } from '../types';
import { CliError, Ctx, Grammar, Handler } from './grammar';

export const configGrammar = new Grammar();
const add = configGrammar.add.bind(configGrammar);
const reject = (message: string): never => { throw new CliError(message); };

/** Deletes a key when the value is undefined, so defaults never appear in the state. */
function set<T extends object, K extends keyof T>(target: T, name: K, value: T[K] | undefined): void {
  if (value === undefined) delete target[name];
  else target[name] = value;
}

export function newInterface(): IfCfg { return {}; }

// ---------------------------------------------------------------- global configuration
const G = 'config' as const;
const cfgOf = (ctx: Ctx) => ctx.device.config;
const enter = (ctx: Ctx, mode: Ctx['device']['session']['mode'], context: string[], range = false) => { ctx.device.session = { mode, context, ...(range ? { range: true } : {}) }; };

add(G, 'rs', 'hostname <name:word>', (ctx) => { if (!/^[A-Za-z][\w-]{0,62}$/.test(ctx.args.name!)) reject('% Hostname contains one or more illegal characters.'); cfgOf(ctx).hostname = ctx.args.name!; });
add(G, 'rs', '[no] service password-encryption', (ctx) => set(cfgOf(ctx), 'passwordEncryption', ctx.no ? undefined : true));
add(G, 'rs', 'enable secret <secret:line>', (ctx) => { cfgOf(ctx).enableSecret = ctx.args.secret!; });
add(G, 'rs', 'enable password <password:line>', (ctx) => { cfgOf(ctx).enablePassword = ctx.args.password!; });
for (const form of ['ip domain-lookup', 'ip domain lookup']) add(G, 'rs', `[no] ${form}`, (ctx) => set(cfgOf(ctx), 'noDomainLookup', ctx.no ? true : undefined));
for (const form of ['ip domain-name', 'ip domain name']) {
  add(G, 'rs', `${form} <domain:word>`, (ctx) => { cfgOf(ctx).domainName = ctx.args.domain!; });
  add(G, 'rs', `no ${form} [<domain:word>]`, (ctx) => { delete cfgOf(ctx).domainName; });
}
add(G, 'rs', '[no] ip name-server <server:ip> [<second:ip>]', (ctx) => {
  const servers = [ctx.args.server!, ctx.args.second].filter((item): item is string => Boolean(item));
  const current = (cfgOf(ctx).nameServers ?? []).filter((item) => !servers.includes(item));
  const next = ctx.no ? current : [...current, ...servers];
  set(cfgOf(ctx), 'nameServers', next.length ? next : undefined);
});
add(G, 'r', '[no] ip dns server', (ctx) => set(cfgOf(ctx), 'dnsServer', ctx.no ? undefined : true));
add(G, 'rs', '[no] ip host <name:word> [<address:ip>]', (ctx) => {
  const hosts = { ...(cfgOf(ctx).hosts ?? {}) };
  const name = ctx.args.name!.toLowerCase();
  if (ctx.no) { if (!hosts[name]) reject(`%${name} not found in the host table`); delete hosts[name]; }
  else hosts[name] = ctx.args.address ?? reject('% Incomplete command.');
  set(cfgOf(ctx), 'hosts', Object.keys(hosts).length ? hosts : undefined);
});
const user = (ctx: Ctx, patch: { password?: string; secret?: string; privilege?: number }) => {
  const users = { ...(cfgOf(ctx).users ?? {}) };
  const current = { ...(users[ctx.args.name!] ?? {}) };
  if (patch.password !== undefined) delete current.secret;
  if (patch.secret !== undefined) delete current.password;
  users[ctx.args.name!] = { ...current, ...patch };
  cfgOf(ctx).users = users;
};
const privilege = (ctx: Ctx) => (ctx.args.level === undefined || ctx.args.level === '1' ? {} : { privilege: Number(ctx.args.level) });
const plain = (text: string) => text.replace(/^0\s+/, '');
add(G, 'rs', 'username <name:word>', (ctx) => user(ctx, {}));
add(G, 'rs', 'username <name:word> privilege <level:int(0-15)>', (ctx) => user(ctx, privilege(ctx)));
add(G, 'rs', 'username <name:word> [privilege <level:int(0-15)>] password <value:line>', (ctx) => user(ctx, { ...privilege(ctx), password: plain(ctx.args.value!) }));
add(G, 'rs', 'username <name:word> [privilege <level:int(0-15)>] secret <value:line>', (ctx) => user(ctx, { ...privilege(ctx), secret: plain(ctx.args.value!) }));
add(G, 'rs', 'no username <name:word>', (ctx) => { const users = { ...(cfgOf(ctx).users ?? {}) }; delete users[ctx.args.name!]; set(cfgOf(ctx), 'users', Object.keys(users).length ? users : undefined); });

add(G, 'rs', '[no] aaa new-model', (ctx) => {
  set(cfgOf(ctx), 'aaaNewModel', ctx.no ? undefined : true);
  if (ctx.no) delete cfgOf(ctx).aaaLogin;
  // "login local" and "no login" are replaced by AAA method lists.
  else for (const line of Object.values(cfgOf(ctx).lines)) if (line.login !== 'authentication') delete line.login;
});
add(G, 'rs', 'aaa authentication login <list:word> <methods:line>', (ctx) => {
  if (!cfgOf(ctx).aaaNewModel) reject("% Invalid input detected at '^' marker.");
  const known = ['local', 'local-case', 'enable', 'line', 'none', 'group tacacs+', 'group radius'];
  const methods: string[] = [];
  const words = ctx.args.methods!.toLowerCase().split(/\s+/);
  while (words.length) { const word = words.shift()!; const method = word === 'group' ? `group ${words.shift() ?? ''}` : word; if (!known.includes(method)) reject("% Invalid input detected at '^' marker."); methods.push(method); }
  const list = 'default'.startsWith(ctx.args.list!.toLowerCase()) && ctx.args.list!.length > 2 ? 'default' : ctx.args.list!;
  cfgOf(ctx).aaaLogin = { ...(cfgOf(ctx).aaaLogin ?? {}), [list]: methods };
});
add(G, 'rs', 'no aaa authentication login <list:word> [<methods:line>]', (ctx) => { const lists = { ...(cfgOf(ctx).aaaLogin ?? {}) }; delete lists[ctx.args.list!]; set(cfgOf(ctx), 'aaaLogin', Object.keys(lists).length ? lists : undefined); });

export function generateRsa(ctx: Ctx, modulus: number): void {
  if (modulus < 360 || modulus > 4096) reject('% A decimal number between 360 and 4096.');
  ctx.device.runtime.rsaModulus = modulus;
  ctx.out.push(`% Generating ${modulus} bit RSA keys, keys will be non-exportable...`, '[OK] (elapsed time was 1 seconds)', `%SSH-5-ENABLED: SSH ${modulus >= 768 ? (cfgOf(ctx).sshVersion === 2 ? '2.0' : '1.99') : '1.5'} has been enabled`);
}
const keyName = (ctx: Ctx) => {
  if (!cfgOf(ctx).domainName) reject('% Please define a domain-name first.');
  if (['Router', 'Switch'].includes(cfgOf(ctx).hostname)) reject('% Please define a hostname other than ' + cfgOf(ctx).hostname + '.');
  return `${cfgOf(ctx).hostname}.${cfgOf(ctx).domainName}`;
};
add(G, 'rs', 'crypto key generate rsa [general-keys]', (ctx) => {
  const name = keyName(ctx);
  if (ctx.device.runtime.rsaModulus) {
    ctx.out.push(`% You already have RSA keys defined named ${name}.`);
    ctx.device.session.pending = { kind: 'rsa-replace', data: [name] };
    return;
  }
  ctx.out.push(`The name for the keys will be: ${name}`, 'Choose the size of the key modulus in the range of 360 to 4096 for your', '  General Purpose Keys. Choosing a key modulus greater than 512 may take', '  a few minutes.', '');
  ctx.device.session.pending = { kind: 'rsa-modulus', data: [] };
});
add(G, 'rs', 'crypto key generate rsa [general-keys] modulus <modulus:int(360-4096)>', (ctx) => { ctx.out.push(`The name for the keys will be: ${keyName(ctx)}`); generateRsa(ctx, Number(ctx.args.modulus)); });
add(G, 'rs', 'crypto key zeroize rsa', (ctx) => {
  if (!ctx.device.runtime.rsaModulus) reject('% No Signature RSA Keys found in configuration.');
  ctx.out.push('% All RSA keys will be removed.', '% All router certs issued using these keys will also be removed.');
  ctx.device.session.pending = { kind: 'rsa-zeroize', data: [] };
});
add(G, 'rs', '[no] ip ssh version [<version:int(1-2)>]', (ctx) => {
  if (ctx.no) { delete cfgOf(ctx).sshVersion; return; }
  if (!ctx.args.version) reject('% Incomplete command.');
  if (ctx.args.version === '2' && ctx.device.runtime.rsaModulus && ctx.device.runtime.rsaModulus < 768) reject('Please create RSA keys (of at least 768 bits size) to enable SSH v2.');
  if (!ctx.device.runtime.rsaModulus && !ctx.loading) ctx.out.push('Please create RSA keys to enable SSH (and of atleast 768 bits for SSH v2).');
  cfgOf(ctx).sshVersion = Number(ctx.args.version) as 1 | 2;
});
add(G, 'rs', 'ip ssh time-out <seconds:int(1-120)>', (ctx) => { cfgOf(ctx).sshTimeout = Number(ctx.args.seconds); });
add(G, 'rs', 'ip ssh authentication-retries <retries:int(0-5)>', (ctx) => { cfgOf(ctx).sshRetries = Number(ctx.args.retries); });
add(G, 'r', '[no] ip routing', (ctx) => set(cfgOf(ctx), 'noIpRouting', ctx.no ? true : undefined));
add(G, 'rs', '[no] ipv6 unicast-routing', (ctx) => set(cfgOf(ctx), 'ipv6Routing', ctx.no ? undefined : true));
add(G, 'rs', '[no] cdp run', (ctx) => set(cfgOf(ctx), 'cdpDisabled', ctx.no ? true : undefined));
add(G, 'rs', '[no] lldp run', (ctx) => set(cfgOf(ctx), 'lldpRun', ctx.no ? undefined : true));
add(G, 's', '[no] ip default-gateway [<gateway:ip>]', (ctx) => set(cfgOf(ctx), 'defaultGateway', ctx.no ? undefined : ctx.args.gateway ?? reject('% Incomplete command.')));

function selectInterface(ctx: Ctx, name: string): void {
  const cfg = cfgOf(ctx);
  if (!cfg.interfaces[name]) {
    const allowed = name.startsWith('Loopback') || (ctx.device.kind === 'switch' && (name.startsWith('Vlan') || name.startsWith('Port-channel')));
    if (!allowed) reject("% Invalid input detected at '^' marker.");
    if (name.startsWith('Port-channel') && Number(name.slice(12)) > 48) reject("% Invalid input detected at '^' marker.");
    cfg.interfaces[name] = newInterface();
  }
}
add([G, 'if', 'vlan', 'line', 'router', 'dhcp', 'acl'], 'rs', 'interface <name:iface>', (ctx) => { selectInterface(ctx, ctx.args.name!); enter(ctx, 'if', [ctx.args.name!]); });
add([G, 'if', 'vlan', 'line', 'router', 'dhcp', 'acl'], 'rs', 'interface range <list:line>', (ctx) => {
  const names = expandRange(ctx.args.list!);
  if (!names || names.some((name) => !cfgOf(ctx).interfaces[name])) return reject("% Invalid input detected at '^' marker.");
  enter(ctx, 'if', names, true);
});
add(G, 'rs', 'no interface <name:iface>', (ctx) => {
  const name = ctx.args.name!;
  if (!isVirtual(name)) reject('% Removal of physical interfaces is not permitted.');
  if (!cfgOf(ctx).interfaces[name]) reject(`% Interface ${name} does not exist.`);
  delete cfgOf(ctx).interfaces[name];
  if (name.startsWith('Port-channel')) for (const cfg of Object.values(cfgOf(ctx).interfaces)) if (cfg.channel?.group === Number(name.slice(12))) { delete cfg.channel; cfg.shutdown = true; }
});
add([G, 'vlan'], 's', 'vlan <list:vlans>', (ctx) => {
  const vlans = parseVlanList(ctx.args.list!)!;
  if (vlans.some((vlan) => vlan >= 1002 && vlan <= 1005)) reject('% Default VLANs 1002-1005 may not be modified.');
  for (const vlan of vlans) cfgOf(ctx).vlans[String(vlan)] ??= {};
  enter(ctx, 'vlan', vlans.map(String));
});
add(G, 's', 'no vlan <list:vlans>', (ctx) => { for (const vlan of parseVlanList(ctx.args.list!)!) { if (vlan === 1) reject('%Default VLAN 1 may not be deleted.'); delete cfgOf(ctx).vlans[String(vlan)]; } });

add(G, 's', '[no] spanning-tree mode <mode:word>', (ctx) => {
  const mode = ctx.args.mode!.toLowerCase();
  if (mode === 'mst') reject('% MST is not supported by this lab simulator.');
  if (!['pvst', 'rapid-pvst'].includes(mode)) reject("% Invalid input detected at '^' marker.");
  set(cfgOf(ctx).stp, 'mode', mode === 'rapid-pvst' && !ctx.no ? 'rapid-pvst' : undefined);
});
const setPriority = (ctx: Ctx, vlan: number, priority: number | undefined) => {
  const table = { ...(cfgOf(ctx).stp.priority ?? {}) };
  if (priority === undefined || priority === 32768) delete table[String(vlan)];
  else table[String(vlan)] = priority;
  set(cfgOf(ctx).stp, 'priority', Object.keys(table).length ? table : undefined);
};
add(G, 's', 'spanning-tree vlan <list:vlans> priority <priority:int(0-61440)>', (ctx) => {
  const priority = Number(ctx.args.priority);
  if (priority % 4096 !== 0) reject('% Bridge Priority must be in increments of 4096.\n% Allowed values are:\n  0     4096  8192  12288 16384 20480 24576 28672\n  32768 36864 40960 45056 49152 53248 57344 61440');
  for (const vlan of parseVlanList(ctx.args.list!)!) setPriority(ctx, vlan, priority);
});
add(G, 's', 'no spanning-tree vlan <list:vlans> priority [<priority:word>]', (ctx) => { for (const vlan of parseVlanList(ctx.args.list!)!) setPriority(ctx, vlan, undefined); });
add(G, 's', 'no spanning-tree vlan <list:vlans> root primary|secondary', (ctx) => { for (const vlan of parseVlanList(ctx.args.list!)!) setPriority(ctx, vlan, undefined); });
add(G, 's', 'spanning-tree vlan <list:vlans> root role=primary|secondary', (ctx) => {
  for (const vlan of parseVlanList(ctx.args.list!)!) {
    if (ctx.args.role === 'secondary') { setPriority(ctx, vlan, 28672); continue; }
    const tree = ctx.net().l2.trees.get(vlan);
    const rootId = tree?.root[ctx.device.id];
    if (rootId === ctx.device.id && cfgOf(ctx).stp.priority?.[String(vlan)] !== undefined) continue;
    const current = rootId && rootId !== ctx.device.id ? bridgePriority(ctx.state.devices[rootId]!, vlan) - vlan : 32768;
    const wanted = current > 24576 ? 24576 : current - 4096;
    if (wanted < 0) reject('% Failed to make the bridge root for vlan ' + vlan + '\n% It may be possible to make the bridge root by setting the priority\n% for some (or all) of these instances to zero.');
    setPriority(ctx, vlan, wanted);
  }
});
add(G, 's', '[no] spanning-tree portfast default', (ctx) => set(cfgOf(ctx).stp, 'portfastDefault', ctx.no ? undefined : true));
add(G, 's', '[no] spanning-tree portfast bpduguard default', (ctx) => set(cfgOf(ctx).stp, 'bpduguardDefault', ctx.no ? undefined : true));

const lines = (ctx: Ctx, names: string[]) => { for (const name of names) cfgOf(ctx).lines[name] ??= {}; enter(ctx, 'line', names); };
add([G, 'line'], 'rs', 'line type=console|aux 0', (ctx) => lines(ctx, [ctx.args.type === 'aux' ? 'aux 0' : 'con 0']));
add([G, 'line'], 'rs', 'line vty <first:int(0-15)> [<last:int(0-15)>]', (ctx) => {
  const [first, last] = [Number(ctx.args.first), Number(ctx.args.last ?? ctx.args.first)];
  if (last < first) reject("% Invalid input detected at '^' marker.");
  lines(ctx, Array.from({ length: last - first + 1 }, (_, index) => `vty ${first + index}`));
});

// ---------------------------------------------------------------- routing
function staticRoute(ctx: Ctx, prefix: string, remove: boolean, table: 'routes' | 'routes6'): void {
  const route: StaticRoute = { prefix, ...(ctx.args.exit ? { exitInterface: ctx.args.exit } : {}), ...(ctx.args.hop ? { nextHop: ctx.args.hop } : {}), ...(ctx.args.distance && ctx.args.distance !== '1' ? { distance: Number(ctx.args.distance) } : {}) };
  if (route.exitInterface && !cfgOf(ctx).interfaces[route.exitInterface]) reject("% Invalid input detected at '^' marker.");
  const same = (item: StaticRoute) => item.prefix === route.prefix && item.exitInterface === route.exitInterface && item.nextHop === route.nextHop;
  if (remove) {
    const matches = (item: StaticRoute) => item.prefix === route.prefix && (!route.exitInterface || item.exitInterface === route.exitInterface) && (!route.nextHop || item.nextHop === route.nextHop);
    if (!cfgOf(ctx)[table].some(matches)) reject('%No matching route to delete');
    cfgOf(ctx)[table] = cfgOf(ctx)[table].filter((item) => !matches(item));
    return;
  }
  cfgOf(ctx)[table] = [...cfgOf(ctx)[table].filter((item) => !same(item)), route];
}
const prefix4 = (ctx: Ctx) => {
  const length = maskLength(ctx.args.mask!)!;
  if (networkOf(ip(ctx.args.network!), length) !== ip(ctx.args.network!)) reject('%Inconsistent address and mask');
  return prefixText(ctx.args.network!, ctx.args.mask!);
};
for (const target of ['<exit:iface>', '<hop:ip>', '<exit:iface> <hop:ip>']) {
  add(G, 'r', `[no] ip route <network:ip> <mask:mask> ${target} [<distance:int(1-255)>]`, (ctx) => {
    if (ctx.args.exit && !ctx.args.hop && !ctx.no && !isSerial(ctx.args.exit)) ctx.out.push('%Default route without gateway, if not a point-to-point interface, may impact performance');
    staticRoute(ctx, prefix4(ctx), ctx.no, 'routes');
  });
}
add(G, 'r', 'no ip route <network:ip> <mask:mask>', (ctx) => staticRoute(ctx, prefix4(ctx), true, 'routes'));
const prefix6 = (ctx: Ctx) => { const parsed = parsePrefix6(ctx.args.prefix!)!; return `${formatIp6(network6(parsed.address, parsed.length))}/${parsed.length}`; };
for (const target of ['<exit:iface>', '<hop:ip6>', '<exit:iface> <hop:ip6>']) {
  add(G, 'r', `[no] ipv6 route <prefix:prefix6> ${target} [<distance:int(1-254)>]`, (ctx) => {
    if (ctx.args.hop) {
      const hop = parseIp6(ctx.args.hop)!;
      if (isLinkLocal(hop) && !ctx.args.exit) reject('% Interface has to be specified for a link-local nexthop');
      ctx.args.hop = formatIp6(hop);
    }
    staticRoute(ctx, prefix6(ctx), ctx.no, 'routes6');
  });
}
add(G, 'r', 'no ipv6 route <prefix:prefix6>', (ctx) => staticRoute(ctx, prefix6(ctx), true, 'routes6'));
add([G, 'if', 'router'], 'r', 'router ospf <process:int(1-65535)>', (ctx) => { cfgOf(ctx).ospf[ctx.args.process!] ??= { networks: [] }; enter(ctx, 'router', [ctx.args.process!]); });
add(G, 'r', 'no router ospf <process:int(1-65535)>', (ctx) => { delete cfgOf(ctx).ospf[ctx.args.process!]; });
add(G, 'r', 'router eigrp|rip|bgp [<id:word>]', () => reject('% This lab simulator supports OSPF and static routing only.'));

const ospf: (change: (ctx: Ctx, process: OspfCfg) => void) => Handler = (change) => (ctx) => change(ctx, cfgOf(ctx).ospf[ctx.device.session.context[0]!]!);
const applyRouterId = (ctx: Ctx) => {
  const process = ctx.device.session.context[0]!;
  const active = ctx.device.runtime.ospfRid[process];
  const wanted = cfgOf(ctx).ospf[process]!.routerId;
  if (!active || !wanted || active === wanted) return;
  if (!ctx.loading && ctx.net().neighbors.some((item) => item.local.device === ctx.device.id && item.local.process === process)) ctx.out.push('% OSPF: Reload or use "clear ip ospf process" command, for this to take effect');
  else ctx.device.runtime.ospfRid[process] = wanted;
};
add('router', 'r', 'router-id <id:ip>', ospf((ctx, process) => { process.routerId = ctx.args.id!; applyRouterId(ctx); }));
add('router', 'r', 'no router-id [<id:ip>]', ospf((_ctx, process) => { delete process.routerId; }));
const area = (text: string) => (/^\d+$/.test(text) ? Number(text) : /^\d+\.\d+\.\d+\.\d+$/.test(text) ? ip(text) : reject("% Invalid input detected at '^' marker."));
add('router', 'r', '[no] network <address:ip> <wildcard:wildcard> area <area:word>', ospf((ctx, process) => {
  const base = formatIp((ip(ctx.args.address!) & ~ip(ctx.args.wildcard!)) >>> 0);
  const statement = { address: base, wildcard: ctx.args.wildcard!, area: area(ctx.args.area!) };
  const others = process.networks.filter((item) => !(item.address === statement.address && item.wildcard === statement.wildcard));
  if (ctx.no) { if (others.length === process.networks.length) reject('% Network statement not found.'); process.networks = others; }
  else process.networks = [...others, statement];
}));
add('router', 'r', '[no] passive-interface default', ospf((ctx, process) => { set(process, 'passiveDefault', ctx.no ? undefined : true); delete process.passive; delete process.active; }));
add('router', 'r', '[no] passive-interface <name:iface>', ospf((ctx, process) => {
  if (!cfgOf(ctx).interfaces[ctx.args.name!]) reject("% Invalid input detected at '^' marker.");
  const field = process.passiveDefault ? 'active' : 'passive';
  const present = process.passiveDefault ? ctx.no : !ctx.no;
  const list = (process[field] ?? []).filter((name) => name !== ctx.args.name);
  if (present) list.push(ctx.args.name!);
  set(process, field, list.length ? list.sort() : undefined);
}));
add('router', 'r', '[no] default-information originate [form=always]', ospf((ctx, process) => set(process, 'defaultOriginate', ctx.no ? undefined : ctx.args.form ? 'always' : 'default')));

// ---------------------------------------------------------------- interfaces
/** Runs for every selected interface; switchport changes on a port-channel reach its members. */
const each = (change: (ctx: Ctx, cfg: IfCfg, name: string) => void, shared = false): Handler => (ctx) => {
  for (const name of ctx.device.session.context) {
    change(ctx, cfgOf(ctx).interfaces[name]!, name);
    if (shared && name.startsWith('Port-channel')) for (const [member, cfg] of Object.entries(cfgOf(ctx).interfaces)) if (cfg.channel?.group === Number(name.slice(12))) change({ ...ctx, out: [] }, cfg, member);
  }
};
const I = 'if' as const;
add(I, 'rs', 'description <text:line>', each((ctx, cfg) => { cfg.description = ctx.args.text!; }));
add(I, 'rs', 'no description', each((_ctx, cfg) => { delete cfg.description; }));
add(I, 'rs', '[no] shutdown', each((ctx, cfg, name) => {
  const was = Boolean(cfg.shutdown);
  set(cfg, 'shutdown', ctx.no ? undefined : true);
  // Shutting a port down and up again is how an administrator clears an err-disabled state.
  if (!ctx.no) { delete ctx.device.runtime.errDisabled[name]; delete ctx.device.runtime.secureMacs[name]; }
  if (was === !ctx.no || ctx.loading) return;
  ctx.out.push(ctx.no ? `%LINK-3-UPDOWN: Interface ${name}, changed state to ${isVirtual(name) || peerOf(ctx.state, ctx.device.id, name) ? 'up' : 'down'}` : `%LINK-5-CHANGED: Interface ${name}, changed state to administratively down`);
}, true));
const layer3 = (ctx: Ctx, name: string) => { if (ctx.device.kind === 'switch' && !name.startsWith('Vlan')) reject("% Invalid input detected at '^' marker."); };
add(I, 'rs', 'ip address <address:ip> <mask:mask>', each((ctx, cfg, name) => {
  layer3(ctx, name);
  const length = maskLength(ctx.args.mask!)!;
  const value = ip(ctx.args.address!);
  const network = networkOf(value, length);
  if (length < 31 && (value === network || value === network + 2 ** (32 - length) - 1)) reject(`Bad mask /${length} for address ${ctx.args.address}`);
  for (const [other, item] of Object.entries(cfgOf(ctx).interfaces)) if (other !== name && item.ip && !item.shutdown) {
    const common = Math.min(length, maskLength(item.ip.mask)!);
    if (networkOf(value, common) === networkOf(ip(item.ip.address), common)) reject(`% ${formatIp(network)} overlaps with ${other}`);
  }
  cfg.ip = { address: ctx.args.address!, mask: ctx.args.mask! };
}));
add(I, 'rs', 'ip address <address:ip> <mask:ip>', () => reject('Bad mask for the address'));
add(I, 'rs', 'no ip address [<address:ip> <mask:mask>]', each((_ctx, cfg) => { delete cfg.ip; }));
const ip6Address = (ctx: Ctx, name: string, form: string) => {
  if (form === 'link-local') { const value = parseIp6(ctx.args.local!)!; if (!isLinkLocal(value)) reject('% Invalid link-local address'); return `${formatIp6(value)}/10`; }
  const parsed = parsePrefix6(ctx.args.address!)!;
  if (form !== 'eui-64') return `${formatIp6(parsed.address)}/${parsed.length}`;
  const mac = BigInt(`0x${macOf(ctx.device, name).replace(/\./g, '')}`) ^ (2n << 40n);
  return `${formatIp6(network6(parsed.address, 64) + ((mac >> 24n) << 40n) + (0xfffen << 24n) + (mac & 0xffffffn))}/${parsed.length}`;
};
for (const [pattern, form] of [['ipv6 address <address:prefix6>', ''], ['ipv6 address <address:prefix6> eui-64', 'eui-64'], ['ipv6 address <local:ip6> link-local', 'link-local']] as const) {
  add(I, 'r', `[no] ${pattern}`, each((ctx, cfg, name) => {
    const text = ip6Address(ctx, name, form);
    const others = (cfg.ip6 ?? []).filter((item) => item !== text && !(form === 'link-local' && item.startsWith('FE8')));
    if (!ctx.no && Object.entries(cfgOf(ctx).interfaces).some(([other, item]) => other !== name && form === '' && item.ip6?.some((value) => { const a = parsePrefix6(value)!; const b = parsePrefix6(text)!; const length = Math.min(a.length, b.length); return !isLinkLocal(a.address) && network6(a.address, length) === network6(b.address, length); }))) reject(`% ${text} overlaps with another interface`);
    const next = ctx.no ? others : [...others, text];
    set(cfg, 'ip6', next.length ? next : undefined);
  }));
}
add(I, 'r', 'no ipv6 address', each((_ctx, cfg) => { delete cfg.ip6; }));
add(I, 'r', 'ipv6 enable', () => undefined);

const onSwitchport = (change: (ctx: Ctx, cfg: IfCfg, name: string) => void) => each((ctx, cfg, name) => { if (name.startsWith('Vlan') || name.startsWith('Loopback')) reject("% Invalid input detected at '^' marker."); change(ctx, cfg, name); }, true);
const S = 's';
add(I, S, 'switchport', () => undefined);
add(I, S, 'no switchport', () => reject('% Routed ports are not available on this switch in the lab simulator.'));
const setMode = (mode: SwitchportMode | undefined) => onSwitchport((ctx, cfg, name) => {
  if (mode === 'trunk' && ctx.device.platform.islCapable && !cfg.encapsulation) reject(`Command rejected: An interface whose trunk encapsulation is "Auto" can not be configured to "trunk" mode.`);
  if (mode?.startsWith('dynamic') && cfg.nonegotiate) reject(`Command rejected: Conflict between 'nonegotiate' and 'dynamic' status on this interface: ${shortInterface(name)}`);
  set(cfg, 'mode', mode === 'dynamic auto' ? undefined : mode);
});
add(I, S, 'switchport mode access', setMode('access'));
add(I, S, 'switchport mode trunk', setMode('trunk'));
add(I, S, 'switchport mode dynamic auto', setMode(undefined));
add(I, S, 'switchport mode dynamic desirable', setMode('dynamic desirable'));
add(I, S, 'no switchport mode [<mode:line>]', setMode(undefined));
const ensureVlan = (ctx: Ctx, vlan: number) => { if (!cfgOf(ctx).vlans[String(vlan)]) { ctx.out.push(`% Access VLAN does not exist. Creating vlan ${vlan}`); cfgOf(ctx).vlans[String(vlan)] = {}; } };
add(I, S, 'switchport access vlan <vlan:int(1-4094)>', onSwitchport((ctx, cfg) => { const vlan = Number(ctx.args.vlan); ensureVlan(ctx, vlan); set(cfg, 'accessVlan', vlan === 1 ? undefined : vlan); }));
add(I, S, 'no switchport access vlan [<vlan:word>]', onSwitchport((_ctx, cfg) => { delete cfg.accessVlan; }));
add(I, S, '[no] switchport voice vlan [<vlan:int(1-4094)>]', onSwitchport((ctx, cfg) => { if (!ctx.no) ensureVlan(ctx, Number(ctx.args.vlan ?? reject('% Incomplete command.'))); set(cfg, 'voiceVlan', ctx.no ? undefined : Number(ctx.args.vlan)); }));
add(I, S, 'switchport trunk encapsulation type=dot1q|isl|negotiate', onSwitchport((ctx, cfg) => {
  if (!ctx.device.platform.islCapable) reject("% Invalid input detected at '^' marker.");
  if (ctx.args.type === 'negotiate' && cfg.mode === 'trunk') reject('Command rejected: An interface in trunk mode must keep a fixed trunk encapsulation.');
  set(cfg, 'encapsulation', ctx.args.type === 'negotiate' ? undefined : ctx.args.type as 'dot1q' | 'isl');
}));
add(I, S, 'no switchport trunk encapsulation [<type:word>]', onSwitchport((_ctx, cfg) => { if (cfg.mode === 'trunk') reject('Command rejected: An interface in trunk mode must keep a fixed trunk encapsulation.'); delete cfg.encapsulation; }));
add(I, S, 'switchport trunk native vlan <vlan:int(1-4094)>', onSwitchport((ctx, cfg) => { const vlan = Number(ctx.args.vlan); set(cfg, 'nativeVlan', vlan === 1 ? undefined : vlan); }));
add(I, S, 'no switchport trunk native vlan [<vlan:word>]', onSwitchport((_ctx, cfg) => { delete cfg.nativeVlan; }));
const EVERY = Array.from({ length: 4094 }, (_, index) => index + 1);
const allowed = (cfg: IfCfg) => (cfg.allowedVlans === undefined ? EVERY : cfg.allowedVlans === 'none' ? [] : parseVlanList(cfg.allowedVlans)!);
const setAllowed = (change: (ctx: Ctx, current: number[]) => number[]) => onSwitchport((ctx, cfg) => { const next = change(ctx, allowed(cfg)); set(cfg, 'allowedVlans', next.length === 4094 ? undefined : next.length ? formatVlanList(next) : 'none'); });
const listed = (ctx: Ctx) => parseVlanList(ctx.args.list!)!;
add(I, S, 'switchport trunk allowed vlan <list:vlans>', setAllowed((ctx) => listed(ctx)));
add(I, S, 'switchport trunk allowed vlan all', setAllowed(() => EVERY));
add(I, S, 'switchport trunk allowed vlan none', setAllowed(() => []));
add(I, S, 'switchport trunk allowed vlan add <list:vlans>', setAllowed((ctx, current) => [...new Set([...current, ...listed(ctx)])]));
add(I, S, 'switchport trunk allowed vlan remove <list:vlans>', setAllowed((ctx, current) => current.filter((vlan) => !listed(ctx).includes(vlan))));
add(I, S, 'switchport trunk allowed vlan except <list:vlans>', setAllowed((ctx) => EVERY.filter((vlan) => !listed(ctx).includes(vlan))));
add(I, S, 'no switchport trunk allowed vlan', setAllowed(() => EVERY));
add(I, S, '[no] switchport nonegotiate', onSwitchport((ctx, cfg, name) => {
  if (!ctx.no && cfg.mode !== 'access' && cfg.mode !== 'trunk') reject(`Command rejected: Conflict between 'nonegotiate' and 'dynamic' status on this interface: ${shortInterface(name)}`);
  set(cfg, 'nonegotiate', ctx.no ? undefined : true);
}));

const LACP = ['active', 'passive'];
add(I, S, 'channel-protocol protocol=lacp|pagp', each((ctx, cfg, name) => {
  if (name.startsWith('Port-channel')) reject("% Invalid input detected at '^' marker.");
  const protocol = ctx.args.protocol as 'lacp' | 'pagp';
  if (cfg.channel && (cfg.channel.mode === 'on' || LACP.includes(cfg.channel.mode) !== (protocol === 'lacp'))) reject(`Command rejected (Port ${shortInterface(name)}): the current mode is not compatible with ${protocol.toUpperCase()}`);
  cfg.channelProtocol = protocol;
}));
add(I, S, 'no channel-protocol [<protocol:word>]', each((_ctx, cfg) => { delete cfg.channelProtocol; }));
add(I, S, 'channel-group <group:int(1-48)> mode mode=active|passive|desirable|auto|on', each((ctx, cfg, name) => {
  if (isVirtual(name)) reject("% Invalid input detected at '^' marker.");
  const mode = ctx.args.mode as ChannelMode;
  const protocol = mode === 'on' ? null : LACP.includes(mode) ? 'lacp' : 'pagp';
  if (cfg.channelProtocol && cfg.channelProtocol !== protocol) reject(`Command rejected (Channel protocol mismatch for interface ${shortInterface(name)} in group ${ctx.args.group}): the interface can not be added to the channel group`);
  const group = Number(ctx.args.group);
  const others = Object.entries(cfgOf(ctx).interfaces).filter(([other, item]) => other !== name && item.channel?.group === group && !ctx.device.session.context.includes(other));
  if (others.some(([, item]) => (item.channel!.mode === 'on' ? null : LACP.includes(item.channel!.mode) ? 'lacp' : 'pagp') !== protocol)) reject(`Command rejected (Port-channel${group}): members must use the same channel protocol`);
  const po = `Port-channel${group}`;
  const keys = ['mode', 'accessVlan', 'encapsulation', 'nativeVlan', 'allowedVlans', 'nonegotiate'] as const;
  const copy = (from: IfCfg, to: IfCfg) => { for (const item of keys) set(to, item, from[item] as never); };
  if (cfgOf(ctx).interfaces[po]) copy(cfgOf(ctx).interfaces[po]!, cfg);
  else {
    cfgOf(ctx).interfaces[po] = newInterface();
    copy(cfg, cfgOf(ctx).interfaces[po]!);
    ctx.out.push(`Creating a port-channel interface Port-channel ${group}`);
  }
  cfg.channel = { group, mode };
}));
add(I, S, 'no channel-group [<rest:line>]', each((_ctx, cfg) => { delete cfg.channel; }));

add(I, S, 'spanning-tree portfast [type=disable|trunk|edge]', each((ctx, cfg, name) => {
  const type = (ctx.args.type ?? 'edge') as NonNullable<IfCfg['portfast']>;
  cfg.portfast = type;
  if (type !== 'disable' && !ctx.loading) ctx.out.push('%Warning: portfast should only be enabled on ports connected to a single', ' host. Connecting hubs, concentrators, switches, bridges, etc... to this', ' interface  when portfast is enabled, can cause temporary bridging loops.', ' Use with CAUTION', '', `%Portfast has been configured on ${name} but will only`, ' have effect when the interface is in a non-trunking mode.');
}, true));
add(I, S, 'no spanning-tree portfast [<type:word>]', each((_ctx, cfg) => { delete cfg.portfast; }, true));
add(I, S, 'spanning-tree bpduguard state=enable|disable', each((ctx, cfg) => { cfg.bpduguard = ctx.args.state as 'enable' | 'disable'; }, true));
add(I, S, 'no spanning-tree bpduguard [<state:word>]', each((_ctx, cfg) => { delete cfg.bpduguard; }, true));
add(I, S, 'spanning-tree guard type=root|loop|none', each((ctx, cfg) => { cfg.guard = ctx.args.type as 'root' | 'loop' | 'none'; }, true));
add(I, S, 'no spanning-tree guard [<type:word>]', each((_ctx, cfg) => { delete cfg.guard; }, true));

const security = (change: (ctx: Ctx, item: NonNullable<IfCfg['portSecurity']>, cfg: IfCfg, name: string) => void) => each((ctx, cfg, name) => {
  const next = { ...(cfg.portSecurity ?? {}) };
  change(ctx, next, cfg, name);
  set(cfg, 'portSecurity', Object.keys(next).length ? next : undefined);
});
add(I, S, '[no] switchport port-security', security((ctx, item, cfg, name) => {
  if (!ctx.no && cfg.mode !== 'access' && cfg.mode !== 'trunk') reject(`Command rejected: ${name} is a dynamic port.`);
  if (!ctx.no && cfg.channel) reject(`Command rejected: ${name} is an EtherChannel port.`);
  set(item, 'enabled', ctx.no ? undefined : true);
}));
add(I, S, 'switchport port-security maximum <maximum:int(1-6144)>', security((ctx, item) => { set(item, 'maximum', ctx.args.maximum === '1' ? undefined : Number(ctx.args.maximum)); }));
add(I, S, 'no switchport port-security maximum [<maximum:word>]', security((_ctx, item) => { delete item.maximum; }));
add(I, S, 'switchport port-security violation action=protect|restrict|shutdown', security((ctx, item) => { set(item, 'violation', ctx.args.action === 'shutdown' ? undefined : ctx.args.action as 'protect' | 'restrict'); }));
add(I, S, 'no switchport port-security violation [<action:word>]', security((_ctx, item) => { delete item.violation; }));
add(I, S, '[no] switchport port-security mac-address sticky', security((ctx, item) => set(item, 'sticky', ctx.no ? undefined : true)));
add(I, S, '[no] switchport port-security mac-address <mac:word>', security((ctx, item) => {
  const mac = ctx.args.mac!.toLowerCase();
  if (!/^[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/.test(mac)) reject("% Invalid input detected at '^' marker.");
  const macs = (item.macs ?? []).filter((value) => value !== mac);
  if (!ctx.no) { if (macs.length >= (item.maximum ?? 1)) reject('Total secure mac-addresses on interface has reached maximum limit.'); macs.push(mac); }
  set(item, 'macs', macs.length ? macs : undefined);
}));

add(I, 'r', 'ip ospf <process:int(1-65535)> area <area:word>', each((ctx, cfg) => { cfgOf(ctx).ospf[ctx.args.process!] ??= { networks: [] }; cfg.ospf = { process: Number(ctx.args.process), area: area(ctx.args.area!) }; }));
add(I, 'r', 'no ip ospf <process:int(1-65535)> area <area:word>', each((_ctx, cfg) => { delete cfg.ospf; }));
for (const [word, field, range] of [['priority', 'ospfPriority', '0-255'], ['cost', 'ospfCost', '1-65535'], ['hello-interval', 'ospfHello', '1-65535'], ['dead-interval', 'ospfDead', '1-65535']] as const) {
  add(I, 'r', `ip ospf ${word} <value:int(${range})>`, each((ctx, cfg) => { const value = Number(ctx.args.value); set(cfg, field, (field === 'ospfPriority' && value === 1) || (field === 'ospfHello' && value === 10) ? undefined : value); }));
  add(I, 'r', `no ip ospf ${word} [<value:word>]`, each((_ctx, cfg) => { delete cfg[field]; }));
}
add(I, 'rs', '[no] ip helper-address [<address:ip>]', each((ctx, cfg, name) => {
  layer3(ctx, name);
  if (!ctx.no && !ctx.args.address) reject('% Incomplete command.');
  const next = ctx.no && !ctx.args.address ? [] : (cfg.helpers ?? []).filter((item) => item !== ctx.args.address);
  if (!ctx.no) next.push(ctx.args.address!);
  set(cfg, 'helpers', next.length ? next : undefined);
}));
add(I, 'r', '[no] ip nat side=inside|outside', each((ctx, cfg) => set(cfg, 'nat', ctx.no ? undefined : ctx.args.side as 'inside' | 'outside')));
add(I, 'rs', 'ip access-group <acl:word> direction=in|out', each((ctx, cfg, name) => { layer3(ctx, name); cfg[ctx.args.direction === 'in' ? 'aclIn' : 'aclOut'] = ctx.args.acl!; }));
add(I, 'rs', 'no ip access-group [<acl:word>] direction=in|out', each((ctx, cfg) => { delete cfg[ctx.args.direction === 'in' ? 'aclIn' : 'aclOut']; }));
add(I, 'rs', '[no] cdp enable', each((ctx, cfg) => set(cfg, 'cdpDisabled', ctx.no ? true : undefined)));
add(I, 'rs', '[no] lldp transmit', each((ctx, cfg) => set(cfg, 'lldpNoTransmit', ctx.no ? true : undefined)));
add(I, 'rs', '[no] lldp receive', each((ctx, cfg) => set(cfg, 'lldpNoReceive', ctx.no ? true : undefined)));
add(I, 'r', 'bandwidth <kbps:int(1-10000000)>', each((ctx, cfg) => { cfg.bandwidth = Number(ctx.args.kbps); }));
add(I, 'r', 'no bandwidth [<kbps:word>]', each((_ctx, cfg) => { delete cfg.bandwidth; }));
add(I, 'r', '[no] clock rate [<rate:int(300-8000000)>]', each((ctx, cfg, name) => { if (!isSerial(name)) reject("% Invalid input detected at '^' marker."); set(cfg, 'clockRate', ctx.no ? undefined : Number(ctx.args.rate ?? reject('% Incomplete command.'))); }));

// ---------------------------------------------------------------- VLAN, lines
add('vlan', 's', 'name <name:word>', (ctx) => { if (ctx.device.session.context.length > 1) reject('% Name cannot be set on more than one VLAN.'); cfgOf(ctx).vlans[ctx.device.session.context[0]!] = { name: ctx.args.name! }; });
add('vlan', 's', 'no name [<name:word>]', (ctx) => { for (const vlan of ctx.device.session.context) cfgOf(ctx).vlans[vlan] = {}; });
const line = (change: (ctx: Ctx, cfg: LineCfg, name: string) => void): Handler => (ctx) => { for (const name of ctx.device.session.context) change(ctx, cfgOf(ctx).lines[name]!, name); };
add('line', 'rs', 'exec-timeout <minutes:int(0-35791)> [<seconds:int(0-2147483)>]', line((ctx, cfg) => { const value = { minutes: Number(ctx.args.minutes), seconds: Number(ctx.args.seconds ?? 0) }; set(cfg, 'execTimeout', value.minutes === 10 && value.seconds === 0 ? undefined : value); }));
add('line', 'rs', 'no exec-timeout', line((_ctx, cfg) => { cfg.execTimeout = { minutes: 0, seconds: 0 }; }));
add('line', 'rs', 'transport input <protocols:line>', line((ctx, cfg, name) => {
  if (name.startsWith('con')) reject("% Invalid input detected at '^' marker.");
  const words = ctx.args.protocols!.toLowerCase().split(/\s+/).map((word) => ['all', 'none', 'ssh', 'telnet'].filter((item) => item.startsWith(word)));
  if (words.some((matches) => matches.length !== 1)) reject("% Invalid input detected at '^' marker.");
  const protocols = [...new Set(words.map((matches) => matches[0]!))].sort();
  if (protocols.length > 1 && protocols.some((item) => item === 'all' || item === 'none')) reject("% Invalid input detected at '^' marker.");
  cfg.transportInput = protocols;
}));
add('line', 'rs', 'no transport input [<protocols:line>]', line((_ctx, cfg) => { cfg.transportInput = ['none']; }));
const noAaa = (ctx: Ctx) => { if (cfgOf(ctx).aaaNewModel) reject("% Invalid input detected at '^' marker."); };
add('line', 'rs', 'login', line((ctx, cfg, name) => { noAaa(ctx); delete cfg.login; if (!cfg.password && !ctx.loading) ctx.out.push(`% Login disabled on line ${name.split(' ')[1]}, until 'password' is set`); }));
add('line', 'rs', 'login local', line((ctx, cfg) => { noAaa(ctx); cfg.login = 'local'; }));
add('line', 'rs', 'no login [local]', line((ctx, cfg) => { noAaa(ctx); cfg.login = 'none'; }));
add('line', 'rs', 'login authentication <list:word>', line((ctx, cfg) => {
  if (!cfgOf(ctx).aaaNewModel) reject("% Invalid input detected at '^' marker.");
  if (ctx.args.list === 'default') { delete cfg.login; delete cfg.loginList; return; }
  if (!cfgOf(ctx).aaaLogin?.[ctx.args.list!]) ctx.out.push(`AAA: Warning authentication list "${ctx.args.list}" is not defined for LOGIN.`);
  cfg.login = 'authentication';
  cfg.loginList = ctx.args.list!;
}));
add('line', 'rs', 'no login authentication [<list:word>]', line((_ctx, cfg) => { delete cfg.login; delete cfg.loginList; }));
add('line', 'rs', 'password <password:line>', line((ctx, cfg) => { cfg.password = plain(ctx.args.password!); }));
add('line', 'rs', 'no password [<password:line>]', line((_ctx, cfg) => { delete cfg.password; }));
add('line', 'rs', '[no] logging synchronous', line((ctx, cfg) => set(cfg, 'loggingSynchronous', ctx.no ? undefined : true)));
add('line', 'rs', 'privilege level <level:int(0-15)>', line((ctx, cfg) => { cfg.privilege = Number(ctx.args.level); }));
add('line', 'rs', '[no] access-class <acl:word> in', line((ctx, cfg) => set(cfg, 'aclIn', ctx.no ? undefined : ctx.args.acl!)));

// ---------------------------------------------------------------- ACLs and NAT
const listFor = (ctx: Ctx, id: string, kind: 'standard' | 'extended') => {
  const existing = cfgOf(ctx).acls[id];
  if (existing && existing.kind !== kind) reject(`% Access list ${id} already exists with a different type.`);
  return (cfgOf(ctx).acls[id] ??= { kind, entries: [] });
};
const describeAce = (entry: object) => JSON.stringify({ ...entry, sequence: 0, log: undefined });
function insertAce(ctx: Ctx, id: string, text: string): void {
  const acl = cfgOf(ctx).acls[id]!;
  const parsed = parseAce(acl.kind, text);
  if (!parsed) return reject("% Invalid input detected at '^' marker.");
  if (acl.entries.some((entry) => describeAce(entry) === describeAce(parsed))) return;
  const sequence = parsed.sequence ?? (acl.entries.length ? Math.max(...acl.entries.map((entry) => entry.sequence)) + 10 : 10);
  if (acl.entries.some((entry) => entry.sequence === sequence)) reject('% Duplicate sequence number');
  acl.entries = [...acl.entries, { ...parsed, sequence }].sort((a, b) => a.sequence - b.sequence);
}
add(G, 'rs', 'access-list <id:int(1-2699)> <entry:line>', (ctx) => {
  const kind = aclKind(ctx.args.id!);
  if (!kind) return reject("% Invalid input detected at '^' marker.");
  if (/^remark\s/i.test(ctx.args.entry!)) return;
  if (!parseAce(kind, ctx.args.entry!)) reject("% Invalid input detected at '^' marker.");
  listFor(ctx, ctx.args.id!, kind);
  insertAce(ctx, ctx.args.id!, ctx.args.entry!);
});
add(G, 'rs', 'no access-list <id:int(1-2699)> [<entry:line>]', (ctx) => { delete cfgOf(ctx).acls[ctx.args.id!]; });
add([G, 'acl'], 'rs', '[no] ip access-list kind=standard|extended <id:word>', (ctx) => {
  const kind = ctx.args.kind as 'standard' | 'extended';
  if (/^\d+$/.test(ctx.args.id!) && aclKind(ctx.args.id!) !== kind) reject("% Invalid input detected at '^' marker.");
  if (ctx.no) { delete cfgOf(ctx).acls[ctx.args.id!]; return; }
  listFor(ctx, ctx.args.id!, kind);
  enter(ctx, 'acl', [ctx.args.id!]);
});
const aclId = (ctx: Ctx) => ctx.device.session.context[0]!;
add('acl', 'rs', '<sequence:int(1-2147483647)> <entry:line>', (ctx) => insertAce(ctx, aclId(ctx), `${ctx.args.sequence} ${ctx.args.entry}`));
add('acl', 'rs', 'verb=permit|deny <entry:line>', (ctx) => insertAce(ctx, aclId(ctx), `${ctx.args.verb} ${ctx.args.entry}`));
add('acl', 'rs', 'remark <text:line>', () => undefined);
add('acl', 'rs', 'no <sequence:int(1-2147483647)>', (ctx) => {
  const acl = cfgOf(ctx).acls[aclId(ctx)]!;
  if (!acl.entries.some((entry) => entry.sequence === Number(ctx.args.sequence))) reject('% Specified access-list entry does not exist.');
  acl.entries = acl.entries.filter((entry) => entry.sequence !== Number(ctx.args.sequence));
});
add('acl', 'rs', 'no verb=permit|deny <entry:line>', (ctx) => {
  const acl = cfgOf(ctx).acls[aclId(ctx)]!;
  const parsed = parseAce(acl.kind, `${ctx.args.verb} ${ctx.args.entry}`);
  if (!parsed || !acl.entries.some((entry) => describeAce(entry) === describeAce(parsed))) return reject('% Specified access-list entry does not exist.');
  acl.entries = acl.entries.filter((entry) => describeAce(entry) !== describeAce(parsed));
});
add(G, 'r', '[no] ip nat inside source static <local:ip> <global:ip>', (ctx) => {
  const others = cfgOf(ctx).natStatic.filter((item) => !(item.local === ctx.args.local && item.global === ctx.args.global));
  if (ctx.no && others.length === cfgOf(ctx).natStatic.length) reject('%Translation not found');
  if (!ctx.no && others.some((item) => item.local === ctx.args.local || item.global === ctx.args.global)) reject(`% ${ctx.args.local} already mapped (${ctx.args.local} -> ${others.find((item) => item.local === ctx.args.local || item.global === ctx.args.global)!.global})`);
  cfgOf(ctx).natStatic = ctx.no ? others : [...others, { local: ctx.args.local!, global: ctx.args.global! }];
  ctx.device.runtime.natTranslations = [];
});
for (const source of ['interface <interface:iface>', 'pool <pool:word>']) {
  add(G, 'r', `[no] ip nat inside source list <acl:word> ${source} [form=overload]`, (ctx) => {
    if (ctx.args.interface && !cfgOf(ctx).interfaces[ctx.args.interface]) reject("% Invalid input detected at '^' marker.");
    const others = cfgOf(ctx).natDynamic.filter((item) => item.acl !== ctx.args.acl);
    if (ctx.no && others.length === cfgOf(ctx).natDynamic.length) reject('%Dynamic mapping not found');
    // IOS always overloads when the source is a single interface address.
    cfgOf(ctx).natDynamic = ctx.no ? others : [...others, { acl: ctx.args.acl!, ...(ctx.args.interface ? { interface: ctx.args.interface, overload: true as const } : { pool: ctx.args.pool!, ...(ctx.args.form ? { overload: true as const } : {}) }) }];
    ctx.device.runtime.natTranslations = [];
  });
}
add(G, 'r', 'ip nat pool <name:word> <start:ip> <end:ip> netmask <mask:mask>', (ctx) => { if (ip(ctx.args.end!) < ip(ctx.args.start!)) reject('%End address less than start address'); cfgOf(ctx).natPools[ctx.args.name!] = { start: ctx.args.start!, end: ctx.args.end!, mask: ctx.args.mask! }; });
add(G, 'r', 'ip nat pool <name:word> <start:ip> <end:ip> prefix-length <length:int(1-30)>', (ctx) => { cfgOf(ctx).natPools[ctx.args.name!] = { start: ctx.args.start!, end: ctx.args.end!, mask: formatIp(lengthToMask(Number(ctx.args.length))) }; });
add(G, 'r', 'no ip nat pool <name:word>', (ctx) => { delete cfgOf(ctx).natPools[ctx.args.name!]; });

// ---------------------------------------------------------------- DHCP and NTP
add([G, 'dhcp'], 'r', '[no] ip dhcp excluded-address <from:ip> [<to:ip>]', (ctx) => {
  const range = { from: ctx.args.from!, to: ctx.args.to ?? ctx.args.from! };
  if (ip(range.to) < ip(range.from)) reject('% End address less than start address');
  const others = cfgOf(ctx).dhcpExcluded.filter((item) => !(item.from === range.from && item.to === range.to));
  if (ctx.no && others.length === cfgOf(ctx).dhcpExcluded.length) reject('% Range is not in the database.');
  cfgOf(ctx).dhcpExcluded = ctx.no ? others : [...others, range];
});
add([G, 'dhcp'], 'r', 'ip dhcp pool <name:word>', (ctx) => { cfgOf(ctx).dhcpPools[ctx.args.name!] ??= {}; enter(ctx, 'dhcp', [ctx.args.name!]); });
add(G, 'r', 'no ip dhcp pool <name:word>', (ctx) => { if (!cfgOf(ctx).dhcpPools[ctx.args.name!]) reject(`% Pool ${ctx.args.name} is not in the database.`); delete cfgOf(ctx).dhcpPools[ctx.args.name!]; ctx.device.runtime.dhcpBindings = ctx.device.runtime.dhcpBindings.filter((item) => item.pool !== ctx.args.name); });
const pool = (change: (ctx: Ctx, item: DhcpPool) => void): Handler => (ctx) => change(ctx, cfgOf(ctx).dhcpPools[ctx.device.session.context[0]!]!);
const setNetwork = (ctx: Ctx, item: DhcpPool, mask: string) => { item.network = { address: formatIp(networkOf(ip(ctx.args.address!), maskLength(mask)!)), mask }; };
add('dhcp', 'r', 'network <address:ip> <mask:mask>', pool((ctx, item) => setNetwork(ctx, item, ctx.args.mask!)));
add('dhcp', 'r', 'network <address:ip> <length:length>', pool((ctx, item) => setNetwork(ctx, item, formatIp(lengthToMask(Number(ctx.args.length!.slice(1)))))));
add('dhcp', 'r', 'network <address:ip>', pool((ctx, item) => { const first = Number(ctx.args.address!.split('.')[0]); setNetwork(ctx, item, first < 128 ? '255.0.0.0' : first < 192 ? '255.255.0.0' : '255.255.255.0'); }));
add('dhcp', 'r', 'no network [<rest:line>]', pool((_ctx, item) => { delete item.network; }));
for (const [word, field] of [['default-router', 'defaultRouters'], ['dns-server', 'dnsServers'], ['netbios-name-server', 'netbiosServers']] as const) {
  add('dhcp', 'r', `${word} <first:ip> [<second:ip>] [<third:ip>]`, pool((ctx, item) => { item[field] = [ctx.args.first, ctx.args.second, ctx.args.third].filter((value): value is string => Boolean(value)); }));
  add('dhcp', 'r', `no ${word} [<rest:line>]`, pool((_ctx, item) => { delete item[field]; }));
}
add('dhcp', 'r', 'domain-name <domain:word>', pool((ctx, item) => { item.domainName = ctx.args.domain!; }));
add('dhcp', 'r', 'no domain-name [<domain:word>]', pool((_ctx, item) => { delete item.domainName; }));
add('dhcp', 'r', 'lease <value:line>', pool((ctx, item) => { if (!/^(infinite|\d{1,3}( \d{1,2}){0,2})$/.test(ctx.args.value!)) reject("% Invalid input detected at '^' marker."); item.lease = ctx.args.value!; }));
add('dhcp', 'r', 'no lease', pool((_ctx, item) => { delete item.lease; }));

const ntp = (ctx: Ctx) => cfgOf(ctx).ntp;
add(G, 'rs', '[no] ntp master [<stratum:int(1-15)>]', (ctx) => set(ntp(ctx), 'master', ctx.no ? undefined : Number(ctx.args.stratum ?? 8)));
add(G, 'rs', 'ntp server <address:ip> [key <key:int(1-4294967295)>] [form=prefer]', (ctx) => {
  ntp(ctx).servers = [...(ntp(ctx).servers ?? []).filter((item) => item.address !== ctx.args.address), { address: ctx.args.address!, ...(ctx.args.key ? { key: Number(ctx.args.key) } : {}), ...(ctx.args.form ? { prefer: true as const } : {}) }];
});
add(G, 'rs', 'no ntp server <address:ip> [<rest:line>]', (ctx) => { const next = (ntp(ctx).servers ?? []).filter((item) => item.address !== ctx.args.address); set(ntp(ctx), 'servers', next.length ? next : undefined); });
add(G, 'rs', 'ntp authentication-key <id:int(1-4294967295)> md5 <key:word>', (ctx) => { ntp(ctx).keys = { ...(ntp(ctx).keys ?? {}), [ctx.args.id!]: ctx.args.key! }; });
add(G, 'rs', 'no ntp authentication-key <id:int(1-4294967295)> [<rest:line>]', (ctx) => { const keys = { ...(ntp(ctx).keys ?? {}) }; delete keys[ctx.args.id!]; set(ntp(ctx), 'keys', Object.keys(keys).length ? keys : undefined); });
add(G, 'rs', '[no] ntp trusted-key <id:int(1-4294967295)>', (ctx) => { const next = (ntp(ctx).trusted ?? []).filter((item) => item !== Number(ctx.args.id)); if (!ctx.no) next.push(Number(ctx.args.id)); set(ntp(ctx), 'trusted', next.length ? next.sort((a, b) => a - b) : undefined); });
add(G, 'rs', '[no] ntp authenticate', (ctx) => set(ntp(ctx), 'authenticate', ctx.no ? undefined : true));

export const inverse = inverseMask;
export const canonical = canonicalInterface;
export function emptyConfig(hostname: string): Config {
  return {
    hostname, interfaces: {}, vlans: { '1': { name: 'default' } }, stp: {}, lines: { 'con 0': {}, ...Object.fromEntries(Array.from({ length: 16 }, (_, index) => [`vty ${index}`, {}])) },
    routes: [], routes6: [], ospf: {}, acls: {}, natStatic: [], natDynamic: [], natPools: {}, dhcpExcluded: [], dhcpPools: {}, ntp: {},
  };
}
