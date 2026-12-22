/** Small, dependency-free IPv4/IPv6 helpers. IPv4 values are unsigned 32-bit numbers, IPv6 values bigints. */

export function parseIp(text: string): number | null {
  const parts = text.split('.');
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part) || Number(part) > 255) return null;
    value = value * 256 + Number(part);
  }
  return value;
}

export function ip(text: string): number {
  const value = parseIp(text);
  if (value === null) throw new Error(`Invalid IPv4 address ${text}`);
  return value;
}

export function formatIp(value: number): string {
  return [24, 16, 8, 0].map((shift) => Math.floor(value / 2 ** shift) % 256).join('.');
}

export function maskLength(mask: string): number | null {
  const value = parseIp(mask);
  if (value === null) return null;
  for (let length = 0; length <= 32; length += 1) if (lengthToMask(length) === value) return length;
  return null;
}

export function lengthToMask(length: number): number {
  return length === 0 ? 0 : (2 ** 32 - 2 ** (32 - length));
}

export function networkOf(address: number, length: number): number {
  const size = 2 ** (32 - length);
  return Math.floor(address / size) * size;
}

export function prefixText(address: string, mask: string): string {
  const length = maskLength(mask) ?? 32;
  return `${formatIp(networkOf(ip(address), length))}/${length}`;
}

export function splitPrefix(prefix: string): { network: number; length: number } {
  const [network = '0.0.0.0', length = '32'] = prefix.split('/');
  return { network: ip(network), length: Number(length) };
}

export function prefixContains(prefix: string, address: number): boolean {
  const { network, length } = splitPrefix(prefix);
  return networkOf(address, length) === network;
}

export function inverseMask(mask: string): string {
  return formatIp(2 ** 32 - 1 - ip(mask));
}

/** ACL/OSPF wildcard comparison: 0 bits must match, 1 bits are ignored. */
export function wildcardMatch(address: number, base: number, wildcard: number): boolean {
  const care = ~wildcard >>> 0;
  return ((address & care) >>> 0) === ((base & care) >>> 0);
}

export function parseIp6(text: string): bigint | null {
  if (!/^[0-9a-fA-F:]+$/.test(text) || text.includes(':::')) return null;
  const halves = text.split('::');
  if (halves.length > 2) return null;
  const groups = (part: string | undefined) => (part ? part.split(':') : []);
  const head = groups(halves[0]);
  const tail = groups(halves[1]);
  if (halves.length === 1 ? head.length !== 8 : head.length + tail.length > 7) return null;
  const all = [...head, ...Array<string>(8 - head.length - tail.length).fill('0'), ...tail];
  if (all.some((group) => !/^[0-9a-fA-F]{1,4}$/.test(group))) return null;
  return all.reduce((sum, group) => (sum << 16n) + BigInt(`0x${group}`), 0n);
}

/** Canonical (RFC 5952 compression, IOS upper case) text. */
export function formatIp6(value: bigint): string {
  const groups = Array.from({ length: 8 }, (_, index) => ((value >> BigInt((7 - index) * 16)) & 0xffffn).toString(16).toUpperCase());
  let best = { start: -1, length: 1 };
  for (let start = 0; start < 8; start += 1) {
    let length = 0;
    while (start + length < 8 && groups[start + length] === '0') length += 1;
    if (length > best.length) best = { start, length };
  }
  if (best.start < 0) return groups.join(':');
  return `${groups.slice(0, best.start).join(':')}::${groups.slice(best.start + best.length).join(':')}`;
}

export function network6(address: bigint, length: number): bigint {
  const host = BigInt(128 - length);
  return (address >> host) << host;
}

export function parsePrefix6(text: string): { address: bigint; length: number } | null {
  const [address, length] = text.split('/');
  if (!address || !length || !/^\d{1,3}$/.test(length) || Number(length) > 128) return null;
  const value = parseIp6(address);
  return value === null ? null : { address: value, length: Number(length) };
}

export function isLinkLocal(address: bigint): boolean {
  return (address >> 118n) === 0x3fan;
}

/** "1-3,7" <-> sorted VLAN numbers. */
export function parseVlanList(text: string): number[] | null {
  const vlans = new Set<number>();
  for (const part of text.split(',')) {
    const match = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(part.trim());
    if (!match) return null;
    const from = Number(match[1]);
    const to = Number(match[2] ?? match[1]);
    if (from < 1 || to > 4094 || to < from) return null;
    for (let vlan = from; vlan <= to; vlan += 1) vlans.add(vlan);
  }
  return [...vlans].sort((a, b) => a - b);
}

export function formatVlanList(vlans: number[]): string {
  const sorted = [...new Set(vlans)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let index = 0; index < sorted.length; index += 1) {
    const start = sorted[index]!;
    let end = start;
    while (sorted[index + 1] === end + 1) { index += 1; end = sorted[index]!; }
    parts.push(end === start ? `${start}` : end === start + 1 ? `${start},${end}` : `${start}-${end}`);
  }
  return parts.join(',');
}
