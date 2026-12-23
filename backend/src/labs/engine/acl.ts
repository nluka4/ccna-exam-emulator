import { ip, parseIp } from './ip';
import { Acl, AclEntry, PortMatch } from './types';

const PORTS: Record<string, number> = { 'ftp-data': 20, ftp: 21, telnet: 23, smtp: 25, domain: 53, bootps: 67, bootpc: 68, tftp: 69, www: 80, pop3: 110, ntp: 123, snmp: 161, snmptrap: 162, syslog: 514 };
const PROTOCOLS = ['ip', 'tcp', 'udp', 'icmp', 'ospf', 'eigrp', 'gre'];

function address(tokens: string[], standard: boolean): { address: string; wildcard: string } | null {
  const first = tokens.shift();
  if (!first) return null;
  if (first.toLowerCase() === 'any') return { address: '0.0.0.0', wildcard: '255.255.255.255' };
  if ('host'.startsWith(first.toLowerCase()) && first.length > 1) {
    const host = tokens.shift();
    return host && parseIp(host) !== null ? { address: host, wildcard: '0.0.0.0' } : null;
  }
  if (parseIp(first) === null) return null;
  if (tokens[0] && parseIp(tokens[0]) !== null) {
    const wildcard = tokens.shift()!;
    // IOS stores the address with the ignored bits cleared.
    const base = (ip(first) & ~ip(wildcard)) >>> 0;
    return { address: [24, 16, 8, 0].map((shift) => (base >>> shift) & 255).join('.'), wildcard };
  }
  return standard ? { address: first, wildcard: '0.0.0.0' } : null;
}

function port(tokens: string[]): PortMatch | undefined | null {
  const operator = tokens[0]?.toLowerCase();
  if (!operator || !['eq', 'gt', 'lt', 'neq', 'range'].includes(operator)) return undefined;
  tokens.shift();
  const read = () => { const text = tokens.shift()?.toLowerCase() ?? ''; return /^\d+$/.test(text) && Number(text) <= 65535 ? Number(text) : PORTS[text] ?? null; };
  const from = read();
  if (from === null) return null;
  if (operator !== 'range') return { operator: operator as PortMatch['operator'], from };
  const to = read();
  return to === null ? null : { operator: 'range', from, to };
}

/** Parses "[seq] permit|deny ..." into an entry; null means the syntax is wrong. */
export function parseAce(kind: Acl['kind'], text: string): (Omit<AclEntry, 'sequence'> & { sequence?: number }) | null {
  const tokens = text.trim().split(/\s+/);
  const sequence = /^\d+$/.test(tokens[0] ?? '') ? Number(tokens.shift()) : undefined;
  const verb = tokens.shift()?.toLowerCase() ?? '';
  const action = verb.length > 0 && 'permit'.startsWith(verb) ? 'permit' : verb.length > 0 && 'deny'.startsWith(verb) ? 'deny' : null;
  if (!action) return null;
  const base = { ...(sequence !== undefined ? { sequence } : {}), action } as const;
  if (kind === 'standard') {
    const source = address(tokens, true);
    const log = tokens[0]?.toLowerCase() === 'log' && Boolean(tokens.shift());
    return source && tokens.length === 0 ? { ...base, protocol: 'ip', source, ...(log ? { log: true } : {}) } : null;
  }
  const protocol = tokens.shift()?.toLowerCase() ?? '';
  if (!PROTOCOLS.includes(protocol)) return null;
  const source = address(tokens, false);
  if (!source) return null;
  const withPorts = protocol === 'tcp' || protocol === 'udp';
  const sourcePort = withPorts ? port(tokens) : undefined;
  if (sourcePort === null) return null;
  const destination = address(tokens, false);
  if (!destination) return null;
  const destinationPort = withPorts ? port(tokens) : undefined;
  if (destinationPort === null) return null;
  const entry: Omit<AclEntry, 'sequence'> & { sequence?: number } = { ...base, protocol, source, destination, ...(sourcePort ? { sourcePort } : {}), ...(destinationPort ? { destinationPort } : {}) };
  for (const token of tokens.map((item) => item.toLowerCase())) {
    if (protocol === 'icmp' && (token === 'echo' || token === 'echo-reply')) entry.icmpType = token;
    else if (protocol === 'tcp' && token === 'established') entry.established = true;
    else if (token === 'log') entry.log = true;
    else return null;
  }
  return entry;
}

export function formatAce(kind: Acl['kind'], entry: AclEntry): string {
  const addressText = (item: { address: string; wildcard: string }) => item.wildcard === '255.255.255.255' ? 'any' : item.wildcard === '0.0.0.0' ? (kind === 'standard' ? item.address : `host ${item.address}`) : `${item.address} ${item.wildcard}`;
  const portText = (item?: PortMatch) => {
    if (!item) return '';
    const name = (value: number) => Object.entries(PORTS).find(([, number]) => number === value)?.[0] ?? String(value);
    return ` ${item.operator} ${name(item.from)}${item.to !== undefined ? ` ${name(item.to)}` : ''}`;
  };
  if (kind === 'standard') return `${entry.action} ${addressText(entry.source)}${entry.log ? ' log' : ''}`;
  return `${entry.action} ${entry.protocol} ${addressText(entry.source)}${portText(entry.sourcePort)} ${addressText(entry.destination!)}${portText(entry.destinationPort)}${entry.icmpType ? ` ${entry.icmpType}` : ''}${entry.established ? ' established' : ''}${entry.log ? ' log' : ''}`;
}

export const aclKind = (id: string): Acl['kind'] | null => {
  const number = Number(id);
  if (!Number.isInteger(number)) return null;
  if ((number >= 1 && number <= 99) || (number >= 1300 && number <= 1999)) return 'standard';
  return (number >= 100 && number <= 199) || (number >= 2000 && number <= 2699) ? 'extended' : null;
};
