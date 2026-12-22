const TYPES = ['FastEthernet', 'GigabitEthernet', 'Serial', 'Loopback', 'Vlan', 'Port-channel'] as const;
const SHORT: Record<string, string> = { FastEthernet: 'Fa', GigabitEthernet: 'Gi', Serial: 'Se', Loopback: 'Lo', Vlan: 'Vl', 'Port-channel': 'Po' };

export function interfaceTypes(prefix: string): string[] {
  return TYPES.filter((type) => type.toLowerCase().startsWith(prefix.toLowerCase()));
}

/** "fa0/1", "FastEthernet 0/1", "po1" -> canonical name; null when it is not an interface name. */
export function canonicalInterface(text: string): string | null {
  const match = /^([a-z-]+?)\s*(\d+(?:\/\d+){0,2})$/i.exec(text.trim());
  if (!match) return null;
  const types = interfaceTypes(match[1]!);
  if (types.length !== 1) return null;
  const type = types[0]!;
  const virtual = type === 'Loopback' || type === 'Vlan' || type === 'Port-channel';
  if (virtual === match[2]!.includes('/')) return null;
  return `${type}${match[2]!.split('/').map(Number).join('/')}`;
}

export function shortInterface(name: string): string {
  const match = /^([A-Za-z-]+)(.*)$/.exec(name);
  return match ? `${SHORT[match[1]!] ?? match[1]}${match[2]}` : name;
}

export const isVirtual = (name: string) => /^(Loopback|Vlan|Port-channel)/.test(name);
export const isSerial = (name: string) => name.startsWith('Serial');

export function compareInterfaces(a: string, b: string): number {
  const parts = (name: string) => {
    const match = /^([A-Za-z-]+)(.*)$/.exec(name);
    return { type: TYPES.indexOf((match?.[1] ?? '') as typeof TYPES[number]), numbers: (match?.[2] ?? '').split('/').map(Number) };
  };
  const left = parts(a);
  const right = parts(b);
  if (left.type !== right.type) return left.type - right.type;
  for (let index = 0; index < Math.max(left.numbers.length, right.numbers.length); index += 1) {
    const difference = (left.numbers[index] ?? 0) - (right.numbers[index] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

/** Expands "fa0/1 - 4 , fa0/8, gi0/1 - gi0/2". */
export function expandRange(text: string): string[] | null {
  const names: string[] = [];
  for (const part of text.split(',')) {
    const match = /^\s*([a-z-]+?\s*[\d/]+)\s*(?:-\s*([a-z-]*\s*[\d/]+)\s*)?$/i.exec(part);
    if (!match) return null;
    const first = canonicalInterface(match[1]!);
    if (!first) return null;
    if (!match[2]) { names.push(first); continue; }
    const base = first.replace(/\d+$/, '');
    const start = Number(/\d+$/.exec(first)![0]);
    const lastText = match[2].trim();
    const last = /^\d+$/.test(lastText) ? `${base}${Number(lastText)}` : canonicalInterface(/^\d/.test(lastText) ? `${/^[A-Za-z-]+/.exec(first)![0]}${lastText}` : lastText);
    if (!last || last.replace(/\d+$/, '') !== base) return null;
    const end = Number(/\d+$/.exec(last)![0]);
    if (end < start) return null;
    for (let number = start; number <= end; number += 1) names.push(`${base}${number}`);
  }
  return names;
}
