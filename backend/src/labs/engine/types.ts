/**
 * Lab simulator state. Everything here is plain JSON so an attempt can be stored, cloned
 * for probes and resumed. A missing optional property always means "IOS default", which
 * keeps configurations comparable regardless of the order commands were entered in.
 */
export type DeviceKind = 'router' | 'switch' | 'host' | 'server' | 'cloud';
/** full: configurable; readonly: console with show commands only; none: visible, no console. */
export type DeviceAccess = 'full' | 'readonly' | 'none';

export type SwitchportMode = 'access' | 'trunk' | 'dynamic auto' | 'dynamic desirable';
export type ChannelMode = 'active' | 'passive' | 'desirable' | 'auto' | 'on';

export interface IfCfg {
  shutdown?: true;
  description?: string;
  ip?: { address: string; mask: string };
  ip6?: string[];
  mode?: SwitchportMode;
  accessVlan?: number;
  voiceVlan?: number;
  encapsulation?: 'dot1q' | 'isl';
  nativeVlan?: number;
  /** Canonical VLAN list; missing = all, "none" = none. */
  allowedVlans?: string;
  nonegotiate?: true;
  channelProtocol?: 'lacp' | 'pagp';
  channel?: { group: number; mode: ChannelMode };
  portfast?: 'edge' | 'trunk' | 'disable';
  bpduguard?: 'enable' | 'disable';
  guard?: 'root' | 'loop' | 'none';
  portSecurity?: { enabled?: true; maximum?: number; violation?: 'protect' | 'restrict'; sticky?: true; macs?: string[] };
  ospf?: { process: number; area: number };
  ospfPriority?: number;
  ospfCost?: number;
  ospfHello?: number;
  ospfDead?: number;
  helpers?: string[];
  nat?: 'inside' | 'outside';
  aclIn?: string;
  aclOut?: string;
  cdpDisabled?: true;
  lldpNoTransmit?: true;
  lldpNoReceive?: true;
  clockRate?: number;
  bandwidth?: number;
}

export interface LineCfg {
  execTimeout?: { minutes: number; seconds: number };
  transportInput?: string[];
  login?: 'local' | 'none' | 'authentication';
  /** Method list used by "login authentication NAME". */
  loginList?: string;
  password?: string;
  loggingSynchronous?: true;
  privilege?: number;
  aclIn?: string;
}

export interface StaticRoute { prefix: string; nextHop?: string; exitInterface?: string; distance?: number }

export interface OspfCfg {
  routerId?: string;
  networks: Array<{ address: string; wildcard: string; area: number }>;
  passive?: string[];
  passiveDefault?: true;
  active?: string[];
  defaultOriginate?: 'default' | 'always';
}

export interface AclEntry {
  sequence: number;
  action: 'permit' | 'deny';
  protocol: string;
  source: { address: string; wildcard: string };
  sourcePort?: PortMatch;
  destination?: { address: string; wildcard: string };
  destinationPort?: PortMatch;
  icmpType?: 'echo' | 'echo-reply';
  established?: true;
  log?: true;
}
export interface PortMatch { operator: 'eq' | 'gt' | 'lt' | 'neq' | 'range'; from: number; to?: number }
export interface Acl { kind: 'standard' | 'extended'; entries: AclEntry[] }

export interface DhcpPool {
  network?: { address: string; mask: string };
  defaultRouters?: string[];
  dnsServers?: string[];
  domainName?: string;
  netbiosServers?: string[];
  lease?: string;
}

export interface Config {
  hostname: string;
  enableSecret?: string;
  enablePassword?: string;
  passwordEncryption?: true;
  noDomainLookup?: true;
  domainName?: string;
  nameServers?: string[];
  dnsServer?: true;
  hosts?: Record<string, string>;
  users?: Record<string, { password?: string; secret?: string; privilege?: number }>;
  aaaNewModel?: true;
  aaaLogin?: Record<string, string[]>;
  sshVersion?: 1 | 2;
  sshTimeout?: number;
  sshRetries?: number;
  noIpRouting?: true;
  ipv6Routing?: true;
  cdpDisabled?: true;
  lldpRun?: true;
  defaultGateway?: string;
  interfaces: Record<string, IfCfg>;
  vlans: Record<string, { name?: string }>;
  stp: { mode?: 'rapid-pvst'; priority?: Record<string, number>; portfastDefault?: true; bpduguardDefault?: true };
  lines: Record<string, LineCfg>;
  routes: StaticRoute[];
  routes6: StaticRoute[];
  ospf: Record<string, OspfCfg>;
  acls: Record<string, Acl>;
  natStatic: Array<{ local: string; global: string }>;
  natDynamic: Array<{ acl: string; interface?: string; pool?: string; overload?: true }>;
  natPools: Record<string, { start: string; end: string; mask: string }>;
  dhcpExcluded: Array<{ from: string; to: string }>;
  dhcpPools: Record<string, DhcpPool>;
  ntp: { master?: number; servers?: Array<{ address: string; key?: number; prefer?: true }>; keys?: Record<string, string>; trusted?: number[]; authenticate?: true };
}

/** End hosts are configured by the scenario, not through IOS. */
export interface HostCfg {
  dhcp?: boolean;
  address?: string;
  mask?: string;
  gateway?: string;
  dns?: string;
  domain?: string;
  address6?: string;
  gateway6?: string;
  /** TCP services offered, for example 80 or 21. */
  services?: number[];
}

export interface Lease { address: string; mask: string; gateway?: string; dns?: string; domain?: string; netbios?: string; server: string }

export interface Runtime {
  rsaModulus?: number;
  ospfRid: Record<string, string>;
  /** Interface -> role, kept between commands because OSPF elections never preempt. */
  ospfRole: Record<string, 'DR' | 'BDR' | 'DROTHER'>;
  errDisabled: Record<string, string>;
  secureMacs: Record<string, string[]>;
  violations: Record<string, number>;
  dhcpBindings: Array<{ address: string; client: string; pool: string }>;
  natTranslations: Array<{ protocol: string; insideGlobal: string; insideLocal: string; outside: string }>;
  log: string[];
  lease?: Lease;
}

export type Mode = 'user' | 'exec' | 'config' | 'if' | 'vlan' | 'line' | 'router' | 'dhcp' | 'acl' | 'loggedout';
export interface Session {
  mode: Mode;
  /** Objects a sub-mode applies to: interfaces, VLANs, lines, OSPF process, pool or ACL. */
  context: string[];
  range?: boolean;
  pending?: { kind: string; data: string[] };
}

export interface DeviceState {
  id: string;
  kind: DeviceKind;
  access: DeviceAccess;
  mac: string;
  /** Layer 3 switch: only then can encapsulation be negotiated (ISL + 802.1Q). */
  platform: { rsaDefault: number; islCapable: boolean };
  config: Config;
  startup: Config | null;
  host?: HostCfg;
  runtime: Runtime;
  session: Session;
}

export interface Link { a: { device: string; port: string }; b: { device: string; port: string } }

export interface LabState { devices: Record<string, DeviceState>; links: Link[]; changed: boolean }

export const isIos = (device: DeviceState) => device.kind === 'router' || device.kind === 'switch';
