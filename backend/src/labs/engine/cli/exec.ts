import { ip, parseIp, parseIp6 } from '../ip';
import { settleOspf } from '../l3';
import { connect, exchange, ping, ping6, sourceAddress, toAddress } from '../traffic';
import { DeviceState } from '../types';
import { CliError, Ctx, Grammar } from './grammar';

export const execGrammar = new Grammar();
const add = execGrammar.add.bind(execGrammar);
const BOTH = ['user', 'exec'] as const;
const both = [...BOTH] as ('user' | 'exec')[];
const reject = (message: string): never => { throw new CliError(message); };
const writable = (ctx: Ctx) => { if (ctx.device.access !== 'full') reject('% This device is read-only in this lab. You can inspect it with show commands.'); };

add(both, 'rs', 'enable', (ctx) => {
  if (ctx.device.session.mode === 'exec') return;
  const { enableSecret, enablePassword } = ctx.device.config;
  if (enableSecret || enablePassword) ctx.device.session.pending = { kind: 'enable', data: ['0'] };
  else ctx.device.session = { mode: 'exec', context: [] };
});
add(both, 'rs', 'disable', (ctx) => { ctx.device.session = { mode: 'user', context: [] }; });
add(both, 'rs', 'exit|logout|quit', (ctx) => { ctx.device.session = { mode: 'loggedout', context: [] }; ctx.out.push('', `${ctx.device.config.hostname} con0 is now available`, '', 'Press RETURN to get started.'); });
add('exec', 'rs', 'configure terminal', (ctx) => { writable(ctx); ctx.device.session = { mode: 'config', context: [] }; ctx.out.push('Enter configuration commands, one per line.  End with CNTL/Z.'); });
add('exec', 'rs', 'configure', (ctx) => { writable(ctx); ctx.device.session.pending = { kind: 'configure', data: [] }; });

export function save(ctx: Ctx): void {
  ctx.device.startup = structuredClone(ctx.device.config);
  ctx.out.push('Building configuration...', '[OK]');
}
add('exec', 'rs', 'write [memory]', (ctx) => { writable(ctx); save(ctx); });
add('exec', 'rs', 'copy running-config startup-config', (ctx) => { writable(ctx); ctx.device.session.pending = { kind: 'copy-run-start', data: [] }; });
add('exec', 'rs', 'clear ip ospf [<process:int(1-65535)>] process', (ctx) => { writable(ctx); ctx.device.session.pending = { kind: 'clear-ospf', data: ctx.args.process ? [ctx.args.process] : Object.keys(ctx.device.config.ospf) }; });
add('exec', 'r', 'clear ip nat translation *', (ctx) => { writable(ctx); ctx.device.runtime.natTranslations = []; });
add('exec', 'r', 'clear ip dhcp binding *', (ctx) => { writable(ctx); ctx.device.runtime.dhcpBindings = []; });
add('exec', 'rs', 'clear logging', (ctx) => { ctx.device.runtime.log = []; });
add(both, 'rs', 'terminal length|width <lines:int(0-512)>', () => undefined);
add(both, 'rs', 'terminal [no] monitor', () => undefined);
add('exec', 'rs', 'reload', () => reject('% Reload is not available in this lab simulator. Use the lab controls to reset a practice lab.'));
add('exec', 'rs', 'debug <what:line>', () => reject('% Debugging is not supported by this lab simulator. Use show commands instead.'));
add('exec', 'rs', 'undebug all', (ctx) => { ctx.out.push('All possible debugging has been turned off'); });

export function clearOspf(ctx: Ctx, processes: string[]): void {
  for (const process of processes) delete ctx.device.runtime.ospfRid[process];
  // The process leaves its segments first, so a DR that restarts hands its role over.
  const saved = ctx.device.config.ospf;
  const interfaces = Object.entries(ctx.device.config.interfaces).map(([name, cfg]) => [name, cfg.ospf] as const);
  ctx.device.config.ospf = {};
  settleOspf(ctx.state);
  ctx.device.config.ospf = saved;
  for (const [name, cfg] of interfaces) if (cfg) ctx.device.config.interfaces[name]!.ospf = cfg;
}

function target(ctx: Ctx, text: string): string {
  if (parseIp(text) !== null) return text;
  if (!ctx.device.config.hosts?.[text.toLowerCase()] && !ctx.device.config.noDomainLookup) ctx.out.push(`Translating "${text}"...domain server (${ctx.device.config.nameServers?.[0] ?? '255.255.255.255'})`);
  const result = toAddress(ctx.state, ctx.net(), ctx.device.id, text);
  return result.address ?? reject('% Unrecognized host or address, or protocol not running.');
}
function icmp(ctx: Ctx, text: string, source?: string): void {
  const six = parseIp6(text);
  if (text.includes(':') && six !== null) {
    const ok = ping6(ctx.state, ctx.net(), ctx.device.id, text);
    ctx.out.push('Type escape sequence to abort.', `Sending 5, 100-byte ICMP Echos to ${text.toUpperCase()}, timeout is 2 seconds:`, ok ? '!!!!!' : '.....', `Success rate is ${ok ? '100 percent (5/5), round-trip min/avg/max = 1/2/4 ms' : '0 percent (0/5)'}`);
    return;
  }
  const address = target(ctx, text);
  const from = source ? ctx.device.config.interfaces[source]?.ip?.address ?? reject('% Invalid source interface - IP not enabled or interface is down') : undefined;
  const result = ping(ctx.state, ctx.net(), ctx.device.id, address, from);
  const mark = result.ok ? '!!!!!' : result.forward && ['no-route', 'filtered'].includes(result.forward.reason) && result.forward.at !== ctx.device.id ? 'U.U.U' : '.....';
  ctx.out.push('Type escape sequence to abort.', `Sending 5, 100-byte ICMP Echos to ${address}, timeout is 2 seconds:`, ...(from ? [`Packet sent with a source address of ${from}`] : []), mark, `Success rate is ${result.ok ? '100 percent (5/5), round-trip min/avg/max = 1/2/4 ms' : '0 percent (0/5)'}`);
}
add(both, 'rs', 'ping [ip|ipv6] <host:word>', (ctx) => icmp(ctx, ctx.args.host!));
add(both, 'rs', 'ping <host:word> source <interface:iface>', (ctx) => icmp(ctx, ctx.args.host!, ctx.args.interface));
add(both, 'rs', 'traceroute [ip] <host:word>', (ctx) => {
  const address = target(ctx, ctx.args.host!);
  const result = exchange(ctx.state, ctx.net(), ctx.device.id, { protocol: 'udp', destination: address, destinationPort: 33434 });
  ctx.out.push('Type escape sequence to abort.', `Tracing the route to ${address}`, '', ...(result.forward?.path ?? []).map((hop, index) => `  ${index + 1} ${hop} 1 msec 1 msec 1 msec`), ...(result.ok ? [] : [`  ${(result.forward?.path.length ?? 0) + 1}  *  *  *`]));
});

/** Local login check shared by the console, remote sessions and lab verification. */
export function authenticate(device: DeviceState, lineName: string, username: string, password: string): boolean {
  const { config } = device;
  const line = config.lines[lineName] ?? {};
  const methods = config.aaaNewModel ? config.aaaLogin?.[line.loginList ?? 'default'] ?? ['local'] : line.login === 'local' ? ['local'] : line.login === 'none' ? ['none'] : ['line'];
  for (const method of methods) {
    if (method === 'none') return true;
    if (method === 'local' || method === 'local-case') { const user = config.users?.[username]; return Boolean(user) && (user!.secret ?? user!.password) === password; }
    if (method === 'enable') return (config.enableSecret ?? config.enablePassword) === password;
    if (method === 'line') return Boolean(line.password) && line.password === password;
  }
  return false;
}
export function promptsFor(device: DeviceState, lineName: string): 'username' | 'password' | 'none' {
  const { config } = device;
  const line = config.lines[lineName] ?? {};
  if (config.aaaNewModel) { const method = (config.aaaLogin?.[line.loginList ?? 'default'] ?? ['local'])[0]!; return method === 'none' ? 'none' : ['enable', 'line'].includes(method) ? 'password' : 'username'; }
  return line.login === 'local' ? 'username' : line.login === 'none' || !line.password ? 'none' : 'password';
}
const remote = (ctx: Ctx, host: string, port: 22 | 23, user: string) => {
  const address = target(ctx, host);
  const result = connect(ctx.state, ctx.net(), ctx.device.id, address, port);
  if (!result.ok) reject(port === 22 ? `% Connection to ${address} failed: ${result.reason}` : `Trying ${address} ...\n% Connection ${result.reason === 'connection refused' ? 'refused by remote host' : 'timed out; remote host not responding'}`);
  ctx.out.push(...(port === 23 ? [`Trying ${address} ... Open`] : []));
  ctx.device.session.pending = { kind: 'remote-login', data: [result.server!, user] };
};
add(both, 'rs', 'ssh -l <user:word> <host:word>', (ctx) => remote(ctx, ctx.args.host!, 22, ctx.args.user!));
add(both, 'rs', 'telnet <host:word>', (ctx) => remote(ctx, ctx.args.host!, 23, ''));
export const reachable = (ctx: Ctx, address: string) => sourceAddress(ctx.state, ctx.net(), ctx.device.id, address) !== null && ip(address) > 0;
