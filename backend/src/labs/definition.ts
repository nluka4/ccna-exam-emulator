import { z } from 'zod';
import { CCNA_DOMAINS } from '../utils/ccnaDomains';

/**
 * A lab definition is data: student-facing text and topology, the starting network as IOS
 * text, and a private rubric. Definitions live in PostgreSQL and private storage; the
 * repository only contains the engine, this schema and original examples.
 */
const device = z.string().min(1).max(40);
const port = z.string().min(2).max(40);
const vlan = z.number().int().min(1).max(4094);

const checkBase = { label: z.string().max(200).optional() };
type CheckInput = { kind: string; label?: string; [name: string]: unknown };
const checkSchema: z.ZodType<Check> = z.lazy(() => z.discriminatedUnion('kind', [
  /** Value at a path of the device configuration, for example ["interfaces","FastEthernet0/3","mode"]. */
  z.object({ ...checkBase, kind: z.literal('config'), device, path: z.array(z.string()).min(1), equals: z.unknown().optional(), oneOf: z.array(z.unknown()).optional(), absent: z.literal(true).optional(), caseInsensitive: z.literal(true).optional(), startup: z.literal(true).optional() }).strict(),
  z.object({ ...checkBase, kind: z.literal('trunk'), device, port, native: vlan.optional(), allowed: z.string().optional(), encapsulation: z.enum(['dot1q', 'isl']).optional() }).strict(),
  z.object({ ...checkBase, kind: z.literal('etherchannel'), device, group: z.number().int(), protocol: z.enum(['lacp', 'pagp']), members: z.array(port), modes: z.array(z.string()).optional() }).strict(),
  z.object({ ...checkBase, kind: z.literal('stpRoot'), vlan, root: device, secondary: device.optional() }).strict(),
  z.object({ ...checkBase, kind: z.literal('ping'), from: device, to: z.string(), expect: z.boolean().default(true) }).strict(),
  z.object({ ...checkBase, kind: z.literal('service'), service: z.enum(['http', 'ftp', 'ssh', 'telnet']), from: device, to: z.string(), expect: z.boolean().default(true) }).strict(),
  z.object({ ...checkBase, kind: z.literal('resolve'), from: device, name: z.string(), address: z.string() }).strict(),
  z.object({ ...checkBase, kind: z.literal('dhcp'), client: device, server: device.optional(), pool: z.string().optional(), first: z.string().optional(), lease: z.record(z.string()).default({}) }).strict(),
  z.object({ ...checkBase, kind: z.literal('dhcpExcluded'), device, network: z.string(), from: z.string(), to: z.string() }).strict(),
  /** `exact`: a network statement equal to the subnet; otherwise any form limited to that subnet. */
  z.object({ ...checkBase, kind: z.literal('ospfAdvertises'), device, process: z.string(), area: z.number().int(), subnets: z.array(z.string()).min(1), form: z.enum(['network', 'interface', 'any']).default('any'), only: z.literal(true).optional() }).strict(),
  z.object({ ...checkBase, kind: z.literal('ospfNeighbor'), device, neighbor: device }).strict(),
  z.object({ ...checkBase, kind: z.literal('ospfRole'), device, port, role: z.enum(['DR', 'BDR', 'DROTHER']) }).strict(),
  z.object({ ...checkBase, kind: z.literal('route'), device, prefix: z.string(), via: z.string().optional(), port: port.optional(), source: z.string().optional() }).strict(),
  z.object({ ...checkBase, kind: z.literal('staticRoute'), device, prefix: z.string(), nextHop: z.string().optional(), exitInterface: port.optional(), distance: z.number().int().default(1), family: z.enum(['ipv4', 'ipv6']).default('ipv4'), nextHopOnly: z.literal(true).optional() }).strict(),
  z.object({ ...checkBase, kind: z.literal('translation'), device, from: device, to: z.string(), global: z.string() }).strict(),
  z.object({ ...checkBase, kind: z.literal('aclShape'), device, acl: z.string(), sequences: z.array(z.number().int()) }).strict(),
  z.object({ ...checkBase, kind: z.literal('aclPermits'), device, acl: z.string(), source: z.string(), expect: z.boolean() }).strict(),
  z.object({ ...checkBase, kind: z.literal('ntp'), device, stratum: z.number().int(), reference: z.string().optional(), authenticated: z.boolean().optional() }).strict(),
  z.object({ ...checkBase, kind: z.literal('ssh'), device, version: z.literal(2).optional(), modulus: z.number().int().optional(), domain: z.string().optional() }).strict(),
  z.object({ ...checkBase, kind: z.literal('login'), device, line: z.string(), username: z.string(), password: z.string() }).strict(),
  z.object({ ...checkBase, kind: z.literal('discovery'), device, port, protocol: z.enum(['cdp', 'lldp']), enabled: z.boolean() }).strict(),
  z.object({ ...checkBase, kind: z.literal('portSecurity'), device, port, maximum: z.number().int(), violation: z.enum(['shutdown', 'restrict', 'protect']) }).strict(),
  z.object({ ...checkBase, kind: z.literal('rootGuard'), device, port }).strict(),
  z.object({ ...checkBase, kind: z.literal('parked'), device, ports: z.array(port).min(1), vlanName: z.string() }).strict(),
  z.object({ ...checkBase, kind: z.literal('saved'), device }).strict(),
  /** Everything outside `allow` must match the starting configuration ("*" matches one path step). */
  z.object({ ...checkBase, kind: z.literal('unchanged'), devices: z.array(device).min(1), allow: z.array(z.string()).default([]) }).strict(),
  /** Runs `then` on a clone after the given failures. */
  z.object({ ...checkBase, kind: z.literal('failure'), shut: z.array(z.tuple([device, port])).min(1), then: z.array(checkSchema).min(1) }).strict(),
  /** Every OSPF router restarts at once: who wins the election on merit? */
  z.object({ ...checkBase, kind: z.literal('reelection'), roles: z.array(z.tuple([device, port, z.enum(['DR', 'BDR', 'DROTHER'])])).min(1) }).strict(),
  z.object({ ...checkBase, kind: z.literal('ipv6Address'), device, port, address: z.string() }).strict(),
  /** Last usable address of any /length subnet inside `network`, reachable from the listed devices. */
  z.object({ ...checkBase, kind: z.literal('lastUsable'), device, port, network: z.string(), length: z.number().int(), reachableFrom: z.array(device).default([]) }).strict(),
  z.object({ ...checkBase, kind: z.literal('anyOf'), checks: z.array(checkSchema).min(2) }).strict(),
]) as unknown as z.ZodType<Check>);

export type Check =
  | (CheckInput & { kind: 'config'; device: string; path: string[]; equals?: unknown; oneOf?: unknown[]; absent?: true; caseInsensitive?: true; startup?: true })
  | (CheckInput & { kind: 'trunk'; device: string; port: string; native?: number; allowed?: string; encapsulation?: string })
  | (CheckInput & { kind: 'etherchannel'; device: string; group: number; protocol: 'lacp' | 'pagp'; members: string[]; modes?: string[] })
  | (CheckInput & { kind: 'stpRoot'; vlan: number; root: string; secondary?: string })
  | (CheckInput & { kind: 'ping'; from: string; to: string; expect: boolean })
  | (CheckInput & { kind: 'service'; service: 'http' | 'ftp' | 'ssh' | 'telnet'; from: string; to: string; expect: boolean })
  | (CheckInput & { kind: 'resolve'; from: string; name: string; address: string })
  | (CheckInput & { kind: 'dhcp'; client: string; server?: string; pool?: string; first?: string; lease: Record<string, string> })
  | (CheckInput & { kind: 'dhcpExcluded'; device: string; network: string; from: string; to: string })
  | (CheckInput & { kind: 'ospfAdvertises'; device: string; process: string; area: number; subnets: string[]; form: 'network' | 'interface' | 'any'; only?: true })
  | (CheckInput & { kind: 'ospfNeighbor'; device: string; neighbor: string })
  | (CheckInput & { kind: 'ospfRole'; device: string; port: string; role: string })
  | (CheckInput & { kind: 'route'; device: string; prefix: string; via?: string; port?: string; source?: string })
  | (CheckInput & { kind: 'staticRoute'; device: string; prefix: string; nextHop?: string; exitInterface?: string; distance: number; family: 'ipv4' | 'ipv6'; nextHopOnly?: true })
  | (CheckInput & { kind: 'translation'; device: string; from: string; to: string; global: string })
  | (CheckInput & { kind: 'aclShape'; device: string; acl: string; sequences: number[] })
  | (CheckInput & { kind: 'aclPermits'; device: string; acl: string; source: string; expect: boolean })
  | (CheckInput & { kind: 'ntp'; device: string; stratum: number; reference?: string; authenticated?: boolean })
  | (CheckInput & { kind: 'ssh'; device: string; version?: 2; modulus?: number; domain?: string })
  | (CheckInput & { kind: 'login'; device: string; line: string; username: string; password: string })
  | (CheckInput & { kind: 'discovery'; device: string; port: string; protocol: 'cdp' | 'lldp'; enabled: boolean })
  | (CheckInput & { kind: 'portSecurity'; device: string; port: string; maximum: number; violation: string })
  | (CheckInput & { kind: 'rootGuard'; device: string; port: string })
  | (CheckInput & { kind: 'parked'; device: string; ports: string[]; vlanName: string })
  | (CheckInput & { kind: 'saved'; device: string })
  | (CheckInput & { kind: 'unchanged'; devices: string[]; allow: string[] })
  | (CheckInput & { kind: 'failure'; shut: Array<[string, string]>; then: Check[] })
  | (CheckInput & { kind: 'reelection'; roles: Array<[string, string, string]> })
  | (CheckInput & { kind: 'ipv6Address'; device: string; port: string; address: string })
  | (CheckInput & { kind: 'lastUsable'; device: string; port: string; network: string; length: number; reachableFrom: string[] })
  | (CheckInput & { kind: 'anyOf'; checks: Check[] });

const objectiveSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** Task this objective belongs to (tasks[].id). */
  task: z.string(),
  title: z.string().min(3).max(300),
  weight: z.number().positive().max(100),
  /** Restrictions and save checks: they already hold at the start, so they only earn points next to real work. */
  guard: z.literal(true).optional(),
  hint: z.string().max(600).optional(),
  checks: z.array(checkSchema).min(1),
}).strict();

const deviceSchema = z.object({
  id: device,
  kind: z.enum(['router', 'switch', 'host', 'server', 'cloud']),
  access: z.enum(['full', 'readonly', 'none']),
  ports: z.array(z.string()).optional(),
  config: z.array(z.string()).optional(),
  startupSaved: z.boolean().optional(),
  mac: z.string().regex(/^[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/).optional(),
  islCapable: z.boolean().optional(),
  rsaDefault: z.number().int().optional(),
  host: z.object({ dhcp: z.boolean().optional(), address: z.string().optional(), mask: z.string().optional(), gateway: z.string().optional(), dns: z.string().optional(), domain: z.string().optional(), address6: z.string().optional(), gateway6: z.string().optional(), services: z.array(z.number().int()).optional() }).strict().optional(),
}).strict();

const position = { x: z.number(), y: z.number() };
export const labDefinitionSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]+$/),
  version: z.number().int().positive(),
  title: z.string().min(3).max(120),
  domain: z.enum(CCNA_DOMAINS),
  tags: z.array(z.string()).default([]),
  estimatedMinutes: z.number().int().min(1).max(60),
  /** Only reviewed labs can be started or drawn into a mock exam. */
  reviewed: z.boolean(),
  unavailableReason: z.string().optional(),
  intro: z.array(z.string()).min(1),
  tasks: z.array(z.object({ id: z.string(), text: z.string(), items: z.array(z.string()).optional() }).strict()).min(1),
  closing: z.array(z.string()).default([]),
  rules: z.array(z.string()).default([]),
  tables: z.array(z.object({ title: z.string(), headers: z.array(z.string()), rows: z.array(z.array(z.string())) }).strict()).default([]),
  topology: z.object({
    width: z.number().default(800),
    height: z.number().default(480),
    nodes: z.array(z.object({ id: z.string(), ...position, label: z.string().optional(), note: z.string().optional(), icon: z.enum(['router', 'switch', 'host', 'server', 'cloud']).optional() }).strict()).min(1),
    /** Which cable ends show their interface name; other links stay unlabelled. */
    labels: z.enum(['none', 'all']).default('none'),
    areas: z.array(z.object({ label: z.string(), ...position, rx: z.number(), ry: z.number() }).strict()).default([]),
    decorations: z.array(z.object({ kind: z.enum(['cloud', 'stub', 'host']), ...position, label: z.string().optional(), to: z.string().optional() }).strict()).default([]),
  }).strict(),
  network: z.object({ devices: z.array(deviceSchema).min(1), links: z.array(z.tuple([z.string(), z.string()])) }).strict(),
  objectives: z.array(objectiveSchema).min(1),
  /** Private: shown only after a practice lab is submitted or the whole mock has ended. */
  solution: z.array(z.object({ device, commands: z.array(z.string()) }).strict()).min(1),
  verification: z.array(z.string()).default([]),
  /** Private notes: what comes from the source and what was reconstructed. */
  provenance: z.object({ source: z.string(), facts: z.array(z.string()).default([]), assumptions: z.array(z.string()).default([]) }).strict(),
}).strict();

export type LabDefinition = z.infer<typeof labDefinitionSchema>;
export type LabObjective = LabDefinition['objectives'][number];
