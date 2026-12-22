import { canonicalInterface, interfaceTypes } from '../interfaces';
import { maskLength, parseIp, parseIp6, parsePrefix6, parseVlanList } from '../ip';
import { Net } from '../l3';
import { DeviceState, LabState, Mode } from '../types';

/**
 * Declarative command grammar. A pattern is a list of words: literals (`access`), choices
 * (`mode=access|trunk`), parameters (`<vlan:int(1-4094)>`) and optional groups (`[brief]`).
 * All patterns are matched in parallel, which gives IOS abbreviation and ambiguity rules.
 */
export interface Ctx {
  state: LabState;
  device: DeviceState;
  args: Record<string, string>;
  no: boolean;
  out: string[];
  net: () => Net;
  loading: boolean;
}
export type Handler = (ctx: Ctx) => void;
type Element = { literal: string[]; name?: string } | { parameter: string; type: string };
export interface Command { modes: Mode[]; kinds: string; elements: Element[]; run: Handler; no: boolean }

export class CliError extends Error {}

const HELP: Record<string, string> = {
  access: 'Set access mode characteristics', 'access-class': 'Filter connections based on an IP access list', 'access-group': 'Specify access control for packets', 'access-list': 'Add or edit an access list', 'access-lists': 'List access lists',
  aaa: 'Authentication, Authorization and Accounting', active: 'Enable LACP unconditionally', add: 'Add VLANs to the current list', address: 'Set the address of an interface', allowed: 'Set allowed VLAN characteristics', always: 'Always advertise default route',
  area: 'Set the OSPF area ID', authenticate: 'Authenticate time sources', authentication: 'Authentication parameters', auto: 'Enable PAgP only if a PAgP device is detected', brief: 'Brief summary', cdp: 'CDP information or configuration', 'channel-group': 'EtherChannel/port bundling configuration', 'channel-protocol': 'Select the channel protocol (LACP, PAgP)',
  clear: 'Reset functions', configure: 'Enter configuration mode', console: 'Primary terminal line', copy: 'Copy from one file to another', crypto: 'Encryption module', default: 'Default settings', 'default-information': 'Control distribution of default information', 'default-router': 'Default routers', description: 'Interface specific description', desirable: 'Enable PAgP unconditionally',
  dhcp: 'DHCP configuration', disable: 'Turn off privileged commands', 'dns-server': 'DNS servers', do: 'Run exec commands in config mode', 'domain-name': 'Define the default domain name', dot1q: 'Interface uses only 802.1q trunking encapsulation', enable: 'Turn on privileged commands or modify enable password', encapsulation: 'Set trunking encapsulation', end: 'Exit from configure mode', etherchannel: 'EtherChannel information',
  'excluded-address': 'Prevent DHCP from assigning certain addresses', 'exec-timeout': 'Set the EXEC timeout', exit: 'Exit from current mode', guard: 'Change an interface\'s spanning-tree guard mode', 'helper-address': 'Specify a destination address for UDP broadcasts', host: 'Add an entry to the IP hostname table', hostname: 'Set system\'s network name', inside: 'Inside address translation', interface: 'Select an interface to configure', interfaces: 'Interface status and configuration',
  ip: 'Global or interface IP configuration', ipv6: 'IPv6 configuration', isl: 'Interface uses only ISL trunking encapsulation', key: 'Long term key operations', lacp: 'Use LACP protocol', line: 'Configure a terminal line', lldp: 'LLDP information or configuration', local: 'Use local username authentication', login: 'Enable password checking', master: 'Act as NTP master clock', maximum: 'Max secure addresses', mode: 'Set trunking or channel mode', name: 'Ascii name of the VLAN',
  nat: 'NAT configuration', native: 'Set trunking native characteristics', neighbor: 'Neighbor list', neighbors: 'Neighbor entries', 'netbios-name-server': 'NetBIOS (WINS) name servers', network: 'Network number and mask', no: 'Negate a command or set its defaults', nonegotiate: 'Device will not engage in negotiation protocol on this interface', ntp: 'Configure or show NTP', on: 'Enable EtherChannel only', ospf: 'Open Shortest Path First (OSPF)', outside: 'Outside address translation', overload: 'Overload an address translation', pagp: 'Use PAgP protocol', passive: 'Enable LACP only if a LACP device is detected',
  'passive-interface': 'Suppress routing updates on an interface', password: 'Set a password', ping: 'Send echo messages', pool: 'Configure an address pool', 'port-security': 'Security related command', portfast: 'Enable an interface to move directly to forwarding on link up', primary: 'Configure this switch as primary root', priority: 'Set the priority', privilege: 'Set privilege level', protocols: 'IP routing protocol process parameters', range: 'interface range command', receive: 'Enable LLDP reception on interface', remove: 'Remove VLANs from the current list', restrict: 'Security violation restrict mode',
  root: 'Set root guard or root bridge', route: 'Establish static routes', router: 'Enable a routing process', 'router-id': 'router-id for this OSPF process', rsa: 'RSA keys', run: 'Enable the protocol globally', 'running-config': 'Current operating configuration', secondary: 'Configure this switch as secondary root', secret: 'Assign an encrypted secret', server: 'Configure a server', service: 'Modify use of network based services', show: 'Show running system information', shutdown: 'Shutdown the selected interface', 'spanning-tree': 'Spanning tree subsystem', ssh: 'Secure Shell', standard: 'Standard access list', extended: 'Extended access list',
  'startup-config': 'Contents of startup configuration', static: 'Specify static local->global mapping', stratum: 'Stratum number', switchport: 'Set switching mode characteristics', terminal: 'Configure from the terminal', traceroute: 'Trace route to destination', transmit: 'Enable LLDP transmission on interface', transport: 'Define transport protocols for line', trunk: 'Trunking characteristics', 'trusted-key': 'Key numbers for trusted time sources', 'unicast-routing': 'Enable unicast routing', username: 'Establish user name authentication', version: 'Protocol or system version', violation: 'Security violation mode', vlan: 'VLAN commands', vty: 'Virtual terminal', write: 'Write running configuration to memory',
};

function parse(pattern: string): Element[][] {
  const expand = (text: string): string[] => {
    const open = text.indexOf('[');
    if (open < 0) return [text];
    let depth = 0;
    let close = open;
    for (; close < text.length; close += 1) { if (text[close] === '[') depth += 1; if (text[close] === ']') { depth -= 1; if (depth === 0) break; } }
    const [before, inner, after] = [text.slice(0, open), text.slice(open + 1, close), text.slice(close + 1)];
    return [...expand(`${before}${inner}${after}`), ...expand(`${before}${after}`)];
  };
  return expand(pattern).map((text) => text.split(/\s+/).filter(Boolean).map((word): Element => {
    const parameter = /^<([\w-]+):(.+)>$/.exec(word);
    if (parameter) return { parameter: parameter[1]!, type: parameter[2]! };
    const named = /^(\w+)=(.+)$/.exec(word);
    return named ? { literal: named[2]!.split('|'), name: named[1]! } : { literal: word.split('|') };
  }));
}

export class Grammar {
  readonly commands: Command[] = [];

  /** `kinds`: "r" routers, "s" switches, "rs" both. A leading "[no]" also accepts the negated form. */
  add(modes: Mode | Mode[], kinds: string, pattern: string, run: Handler): void {
    const negatable = pattern.startsWith('[no] ');
    for (const elements of parse(negatable ? pattern.slice(5) : pattern)) this.commands.push({ modes: [modes].flat(), kinds, elements, run, no: negatable });
  }

  for(mode: Mode, kind: string): Command[] {
    return this.commands.filter((command) => command.modes.includes(mode) && command.kinds.includes(kind === 'switch' ? 's' : 'r'));
  }
}

function accepts(type: string, token: string): boolean {
  const integer = /^int\((\d+)-(\d+)\)$/.exec(type);
  if (integer) return /^\d+$/.test(token) && Number(token) >= Number(integer[1]) && Number(token) <= Number(integer[2]);
  switch (type) {
    case 'ip': case 'wildcard': return parseIp(token) !== null;
    case 'mask': return maskLength(token) !== null;
    case 'ip6': return parseIp6(token) !== null;
    case 'prefix6': return parsePrefix6(token) !== null;
    case 'length': return /^\/([1-9]|[12]\d|3[0-2])$/.test(token);
    case 'vlans': return parseVlanList(token) !== null;
    case 'iface': return canonicalInterface(token) !== null;
    default: return true;
  }
}

interface Thread { command: Command; position: number; args: Record<string, string>; partial?: string }
export type Match = { kind: 'ok'; command: Command; args: Record<string, string> } | { kind: 'ambiguous' } | { kind: 'incomplete' } | { kind: 'invalid'; index: number };

function step(threads: Thread[], token: string, rest: string): { threads: Thread[]; ambiguous: boolean; line: boolean } {
  const next = (thread: Thread) => thread.command.elements[thread.position];
  const literals = threads.flatMap((thread) => { const element = next(thread); return element && 'literal' in element && !thread.partial ? element.literal.map((word) => ({ thread, element, word })) : []; });
  const lower = token.toLowerCase();
  let words = literals.filter((item) => item.word === lower);
  const typed: Thread[] = [];
  let line = false;
  for (const thread of threads) {
    const element = next(thread);
    if (!element || 'literal' in element) continue;
    if (thread.partial !== undefined) {
      if (/^\d+(\/\d+){0,2}$/.test(token) && canonicalInterface(thread.partial + token)) typed.push({ ...thread, partial: undefined, position: thread.position + 1, args: { ...thread.args, [element.parameter]: canonicalInterface(thread.partial + token)! } });
      continue;
    }
    if (element.type === 'line') { typed.push({ ...thread, position: thread.position + 1, args: { ...thread.args, [element.parameter]: rest } }); line = true; continue; }
    if (element.type === 'iface' && /^[a-z-]+$/i.test(token) && interfaceTypes(token).length === 1) { typed.push({ ...thread, partial: token }); continue; }
    if (accepts(element.type, token)) typed.push({ ...thread, position: thread.position + 1, args: { ...thread.args, [element.parameter]: element.type === 'iface' ? canonicalInterface(token)! : token } });
  }
  if (words.length === 0) {
    words = literals.filter((item) => item.word.startsWith(lower));
    const distinct = new Set(words.map((item) => item.word));
    if (distinct.size > 1) {
      if (typed.some((thread) => !['word', 'line'].includes((thread.command.elements[thread.partial === undefined ? thread.position - 1 : thread.position] as { type: string }).type))) return { threads: typed, ambiguous: false, line };
      return { threads: [], ambiguous: true, line: false };
    }
  }
  if (words.length > 0) {
    return { threads: words.map(({ thread, element, word }) => ({ ...thread, position: thread.position + 1, args: element.name ? { ...thread.args, [element.name]: word } : thread.args })), ambiguous: false, line: false };
  }
  return { threads: typed, ambiguous: false, line };
}

export function match(commands: Command[], tokens: string[]): Match {
  let threads: Thread[] = commands.map((command) => ({ command, position: 0, args: {} }));
  for (let index = 0; index < tokens.length; index += 1) {
    const result = step(threads, tokens[index]!, tokens.slice(index).join(' '));
    if (result.ambiguous) return { kind: 'ambiguous' };
    if (result.threads.length === 0) return { kind: 'invalid', index };
    threads = result.threads;
    if (result.line) { const done = threads.find((thread) => thread.position === thread.command.elements.length); if (done) return { kind: 'ok', command: done.command, args: done.args }; }
  }
  const complete = threads.find((thread) => thread.partial === undefined && thread.position === thread.command.elements.length);
  return complete ? { kind: 'ok', command: complete.command, args: complete.args } : { kind: 'incomplete' };
}

function describe(type: string): string {
  const integer = /^int\((\d+)-(\d+)\)$/.exec(type);
  if (integer) return `<${integer[1]}-${integer[2]}>`;
  return ({ ip: 'A.B.C.D', mask: 'A.B.C.D', wildcard: 'A.B.C.D', ip6: 'X:X:X:X::X', prefix6: 'X:X:X:X::X/<0-128>', length: '/nn', line: 'LINE', vlans: 'WORD' } as Record<string, string>)[type] ?? 'WORD';
}

/** Choices for context-sensitive help: the words that may follow `tokens`, filtered by `partial`. */
export function choices(commands: Command[], tokens: string[], partial: string): Array<{ word: string; help: string }> | null {
  let threads: Thread[] = commands.map((command) => ({ command, position: 0, args: {} }));
  for (let index = 0; index < tokens.length; index += 1) {
    const result = step(threads, tokens[index]!, tokens.slice(index).join(' '));
    if (result.threads.length === 0) return null;
    threads = result.threads;
  }
  const found = new Map<string, string>();
  for (const thread of threads) {
    const element = thread.command.elements[thread.position];
    if (!element) { if (!partial) found.set('<cr>', ''); continue; }
    if ('literal' in element) element.literal.filter((word) => word.startsWith(partial.toLowerCase())).forEach((word) => found.set(word, HELP[word] ?? ''));
    else if (element.type === 'iface') {
      if (thread.partial !== undefined) found.set('<0-9>', 'Interface number');
      else interfaceTypes(partial).forEach((type) => found.set(type, `${type} interface`));
    } else if (!partial || accepts(element.type, partial)) found.set(describe(element.type), element.parameter.replace(/([A-Z])/g, ' $1').toLowerCase());
  }
  return [...found].map(([word, help]) => ({ word, help })).sort((a, b) => (a.word === '<cr>' ? 1 : b.word === '<cr>' ? -1 : a.word < b.word ? -1 : 1));
}
