import { describe, expect, it } from 'vitest';
import { buildState, complete, execute, help, NetworkSpec } from '../../src/labs/engine/engine';
import { computeNet } from '../../src/labs/engine/l3';
import { renderConfig } from '../../src/labs/engine/render';
import { ftpPassive, connect, ping } from '../../src/labs/engine/traffic';
import { LabState } from '../../src/labs/engine/types';
import { formatIp6, formatVlanList, parseIp6 } from '../../src/labs/engine/ip';

const type = (state: LabState, device: string, ...lines: string[]) => lines.map((line) => execute(state, device, line));
const last = (state: LabState, device: string, ...lines: string[]) => type(state, device, ...lines).pop()!;

const switches = (extraA: string[] = [], extraB: string[] = []): NetworkSpec => ({
  devices: [
    { id: 'S1', kind: 'switch', access: 'full', ports: ['FastEthernet0/1-6'], islCapable: true, mac: '0000.1111.0000', config: extraA },
    { id: 'S2', kind: 'switch', access: 'readonly', ports: ['FastEthernet0/1-6'], islCapable: true, mac: '0000.0111.0000', config: extraB },
    { id: 'H1', kind: 'host', access: 'full', host: { address: '10.0.0.1', mask: '255.255.255.0' } },
    { id: 'H2', kind: 'host', access: 'full', host: { address: '10.0.0.2', mask: '255.255.255.0' } },
  ],
  links: [['S1:Fa0/1', 'S2:Fa0/1'], ['S1:Fa0/2', 'S2:Fa0/2'], ['S1:Fa0/3', 'H1:Ethernet0'], ['S2:Fa0/3', 'H2:Ethernet0']],
});

describe('IOS-style command line', () => {
  const state = () => buildState(switches());

  it('moves between modes with abbreviations, end, exit and Ctrl+Z', () => {
    const lab = state();
    expect(last(lab, 'S1', 'en').prompt).toBe('S1#');
    expect(last(lab, 'S1', 'conf t').prompt).toBe('S1(config)#');
    expect(last(lab, 'S1', 'int fa0/3').prompt).toBe('S1(config-if)#');
    expect(last(lab, 'S1', 'int range fa0/3 - 4 , fa0/6').prompt).toBe('S1(config-if-range)#');
    expect(last(lab, 'S1', 'line vty 0 4').prompt).toBe('S1(config-line)#');
    expect(last(lab, 'S1', 'exit').prompt).toBe('S1(config)#');
    expect(last(lab, 'S1', 'vlan 10').prompt).toBe('S1(config-vlan)#');
    expect(last(lab, 'S1', '\u001a').prompt).toBe('S1#');
  });

  it('rejects ambiguous, incomplete, invalid and wrong-mode commands without changing anything', () => {
    const lab = state();
    type(lab, 'S1', 'enable');
    const before = JSON.stringify(lab.devices.S1!.config);
    expect(last(lab, 'S1', 'co').output).toContain('Ambiguous command');
    expect(last(lab, 'S1', 'show ip').output).toContain('Incomplete command');
    expect(last(lab, 'S1', 'vlan 10').output).toContain('Invalid input');
    type(lab, 'S1', 'conf t', 'int fa0/3');
    const bad = last(lab, 'S1', 'switchport mode banana');
    expect(bad.output).toContain('Invalid input');
    expect(bad.output.split('\n')[0]!.indexOf('^')).toBe('S1(config-if)#switchport mode '.length);
    expect(last(lab, 'S1', 'switchport trunk allowed vlan 10,,20').output).toContain('Invalid input');
    expect(JSON.stringify(lab.devices.S1!.config)).toBe(before);
    expect(lab.changed).toBe(false);
  });

  it('offers contextual help and completion', () => {
    const lab = state();
    type(lab, 'S1', 'en', 'conf t', 'int fa0/1');
    expect(help(lab, 'S1', 'switchport mode ')).toMatch(/access[\s\S]*dynamic[\s\S]*trunk/);
    expect(help(lab, 'S1', 'channel-group 1 mode ')).toMatch(/active[\s\S]*desirable[\s\S]*passive/);
    expect(help(lab, 'S1', 'sw')).toContain('switchport');
    expect(complete(lab, 'S1', 'switchport mo')).toBe('switchport mode ');
    expect(complete(lab, 'S1', 'switchport mode t')).toBe('switchport mode trunk ');
    expect(complete(lab, 'S1', 's')).toBe('s');
  });

  it('runs do commands, output filters and keeps case-sensitive values', () => {
    const lab = state();
    type(lab, 'S1', 'en', 'conf t', 'username BosS password PaSs!W', 'vlan 10', 'name MixedCase', 'exit');
    expect(last(lab, 'S1', 'do show run | include username').output).toBe('username BosS password 0 PaSs!W');
    expect(last(lab, 'S1', 'do sh vlan br').output).toContain('MixedCase');
    expect(last(lab, 'S1', 'do show run | section vlan 10').output).toBe('vlan 10\n name MixedCase');
  });

  it('explains commands typed in the wrong mode without running them', () => {
    const lab = state();
    expect(last(lab, 'S1', 'show running-config').hint).toContain('"enable"');
    expect(last(lab, 'S1', 'en', 'vlan 10').hint).toContain('configure terminal');
    expect(last(lab, 'S1', 'do show vlan').hint).toContain('without "do"');
    const config = last(lab, 'S1', 'conf t', 'interface fa0/3', 'show vlan brief');
    expect(config).toMatchObject({ accepted: false, prompt: 'S1(config-if)#' });
    expect(config.output.split('\n')[0]!.indexOf('^')).toBe('S1(config-if)#'.length);
    expect(config.hint).toContain('"do show vlan brief"');
    expect(last(lab, 'S1', 'banana').hint).toBeUndefined();
    expect(last(lab, 'S1', 'do show vlan').hint).toBeUndefined();
  });

  it('restarts OSPF from configuration mode with do, so a new router ID takes effect', () => {
    const config = (host: number) => ['interface Gi0/0', `ip address 10.0.0.${host} 255.255.255.0`, 'no shutdown', 'router ospf 1', 'network 10.0.0.0 0.0.0.255 area 0'];
    const lab = buildState({ devices: ['S1', 'S2'].map((id, index) => ({ id, kind: 'router' as const, access: 'full' as const, ports: ['GigabitEthernet0/0'], config: config(index + 1) })), links: [['S1:Gi0/0', 'S2:Gi0/0']] });
    type(lab, 'S1', 'en', 'conf t', 'router ospf 1');
    expect(last(lab, 'S1', 'clear ip ospf process').hint).toContain('"do clear ip ospf process"');
    expect(last(lab, 'S1', 'router-id 9.9.9.9').output).toContain('clear ip ospf process');
    expect(last(lab, 'S1', 'do show ip protocols').output).not.toContain('9.9.9.9');
    expect(last(lab, 'S1', 'do clear ip ospf process').prompt).toContain('Reset ALL OSPF processes');
    expect(last(lab, 'S1', 'yes').prompt).toBe('S1(config-router)#');
    expect(last(lab, 'S1', 'do show ip protocols').output).toContain('9.9.9.9');
  });

  it('points at the mistake inside a do command', () => {
    const lab = state();
    const line = last(lab, 'S1', 'en', 'conf t', 'do show banana').output.split('\n')[0]!;
    expect(line.indexOf('^')).toBe('S1(config)#do show '.length);
  });

  it('separates running and startup configuration', () => {
    const lab = state();
    type(lab, 'S1', 'en', 'conf t', 'vlan 77', 'end');
    expect(last(lab, 'S1', 'show start').output).not.toContain('vlan 77');
    expect(last(lab, 'S1', 'copy run start').prompt).toContain('Destination filename');
    expect(last(lab, 'S1', '').output).toContain('[OK]');
    expect(last(lab, 'S1', 'show startup-config').output).toContain('vlan 77');
    type(lab, 'S1', 'conf t', 'no vlan 77', 'end');
    expect(last(lab, 'S1', 'show start').output).toContain('vlan 77');
  });

  it('refuses configuration on read-only devices but allows inspection', () => {
    const lab = state();
    type(lab, 'S2', 'en');
    expect(last(lab, 'S2', 'conf t').output).toContain('read-only');
    expect(last(lab, 'S2', 'show vlan').output).toContain('default');
  });

  it('gives honest feedback for unsupported features', () => {
    const lab = state();
    expect(last(lab, 'S1', 'en', 'reload').output).toContain('not available');
    expect(last(lab, 'S1', 'debug ip packet').output).toContain('not supported');
  });

  it('protects enable mode and the console with the configured credentials', () => {
    const lab = buildState(switches(['enable secret cisco', 'username ann secret pw', 'aaa new-model', 'aaa authentication login default local']));
    expect(last(lab, 'S1', 'enable').prompt).toBe('Password: ');
    expect(last(lab, 'S1', 'wrong').prompt).toBe('Password: ');
    expect(last(lab, 'S1', 'cisco').prompt).toBe('S1#');
    type(lab, 'S1', 'exit');
    expect(last(lab, 'S1', '').prompt).toBe('Username: ');
    expect(last(lab, 'S1', 'ann', 'bad').output).toContain('Authentication failed');
    expect(last(lab, 'S1', 'ann', 'pw').prompt).toBe('S1>');
  });

  it('writes configurations that load back to the same state', () => {
    const lab = buildState(switches(['vlan 10', 'name Users', 'interface Fa0/3', 'switchport mode access', 'switchport access vlan 10', 'switchport port-security maximum 2', 'switchport port-security violation restrict', 'switchport port-security', 'interface fa0/4', 'spanning-tree guard root', 'spanning-tree vlan 10 priority 4096', 'line con 0', 'exec-timeout 5 0', 'line vty 0 4', 'transport input ssh']));
    const text = renderConfig(lab.devices.S1!, lab.devices.S1!.config).filter((line) => !/^(version|no service|end|Current)/.test(line));
    const again = buildState(switches(text));
    expect(again.devices.S1!.config).toEqual(lab.devices.S1!.config);
  });
});

describe('switching', () => {
  const trunk = ['switchport trunk encapsulation dot1q', 'switchport mode trunk'];
  const channel = (mode: string) => ['interface range Fa0/1 - 2', ...trunk, `channel-group 1 mode ${mode}`, 'interface Po1', ...trunk];

  it('bundles only compatible negotiation modes', () => {
    const outcomes = [['active', 'passive', true], ['active', 'active', true], ['passive', 'passive', false], ['desirable', 'auto', true], ['auto', 'auto', false], ['active', 'desirable', false], ['on', 'on', true], ['on', 'active', false]] as const;
    for (const [a, b, expected] of outcomes) {
      const lab = buildState(switches(channel(a), channel(b)));
      const summary = last(lab, 'S1', 'en', 'show etherchannel summary').output;
      expect([a, b, summary.includes('Fa0/1(P)')]).toEqual([a, b, expected]);
    }
  });

  it('needs a fixed encapsulation before trunk mode and refuses conflicting protocols', () => {
    const lab = buildState(switches(['interface fa0/1', 'channel-protocol lacp']));
    type(lab, 'S1', 'en', 'conf t', 'int fa0/1');
    expect(last(lab, 'S1', 'switchport mode trunk').output).toContain('Command rejected');
    expect(last(lab, 'S1', 'channel-group 1 mode desirable').output).toContain('protocol mismatch');
    expect(last(lab, 'S1', 'switchport trunk encap dot1q', 'switchport mode trunk').output).toBe('');
    expect(last(lab, 'S1', 'switchport nonegotiate').output).toBe('');
  });

  it('needs both trunk ends to carry a VLAN', () => {
    const access = ['vlan 10', 'interface Fa0/3', 'switchport mode access', 'switchport access vlan 10'];
    const lab = buildState(switches([...access, 'interface fa0/1', ...trunk], [...access, 'interface fa0/1', ...trunk]));
    lab.links.splice(1, 1);
    const reach = () => ping(lab, computeNet(lab), 'H1', '10.0.0.2').ok;
    expect(reach()).toBe(true);
    type(lab, 'S1', 'en', 'conf t', 'int fa0/1', 'switchport trunk allowed vlan 1,20');
    expect(reach()).toBe(false);
    type(lab, 'S1', 'switchport trunk allowed vlan add 10');
    expect(reach()).toBe(true);
    type(lab, 'S1', 'no vlan 10', 'exit', 'no vlan 10');
    expect(reach()).toBe(false);
  });

  it('elects the root by priority then MAC address and blocks one redundant link', () => {
    const lab = buildState(switches());
    expect(last(lab, 'S1', 'en', 'show spanning-tree vlan 1').output).toMatch(/Altn BLK/);
    expect(last(lab, 'S1', 'show spanning-tree vlan 1').output).not.toContain('This bridge is the root');
    type(lab, 'S1', 'conf t', 'spanning-tree vlan 1 root primary', 'end');
    expect(last(lab, 'S1', 'show spanning-tree vlan 1').output).toContain('This bridge is the root');
    expect(last(lab, 'S1', 'conf t', 'spanning-tree vlan 1 priority 1000').output).toContain('increments of 4096');
  });

  it('marks a root-guarded port inconsistent when a better bridge appears', () => {
    const lab = buildState(switches(['interface range fa0/1 - 2', 'spanning-tree guard root']));
    expect(last(lab, 'S1', 'en', 'show spanning-tree inconsistentports').output).toContain('Root Inconsistent');
    expect(ping(lab, computeNet(lab), 'H1', '10.0.0.2').ok).toBe(false);
  });
});

const routers: NetworkSpec = {
  devices: [
    { id: 'R1', kind: 'router', access: 'full', ports: ['Fa0/0', 'Fa0/1'], config: ['int fa0/0', 'ip address 10.0.12.1 255.255.255.0', 'no shut', 'int fa0/1', 'ip address 192.168.1.1 255.255.255.0', 'no shut', 'router ospf 1', 'router-id 1.1.1.1', 'network 10.0.12.0 0.0.0.255 area 0', 'network 192.168.1.0 0.0.0.255 area 0'] },
    { id: 'R2', kind: 'router', access: 'full', ports: ['Fa0/0', 'Fa0/1', 'Se0/0'], config: ['int fa0/0', 'ip address 10.0.12.2 255.255.255.0', 'no shut', 'int se0/0', 'ip address 10.0.23.2 255.255.255.252', 'no shut', 'router ospf 1', 'router-id 2.2.2.2', 'network 10.0.12.0 0.0.0.255 area 0', 'network 10.0.23.0 0.0.0.3 area 1'] },
    { id: 'R3', kind: 'router', access: 'full', ports: ['Fa0/0', 'Se0/0'], config: ['int lo0', 'ip address 3.3.3.3 255.255.255.0', 'int se0/0', 'ip address 10.0.23.1 255.255.255.252', 'no shut', 'router ospf 1', 'network 10.0.23.0 0.0.0.3 area 1', 'network 3.3.3.0 0.0.0.255 area 1'] },
    { id: 'PC', kind: 'host', access: 'full', host: { address: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' } },
  ],
  links: [['R1:Fa0/0', 'R2:Fa0/0'], ['R2:Se0/0', 'R3:Se0/0'], ['R1:Fa0/1', 'PC:Ethernet0']],
};

describe('routing', () => {
  it('learns intra-area, inter-area and default routes over OSPF', () => {
    const lab = buildState(routers);
    const table = last(lab, 'R1', 'en', 'show ip route').output;
    expect(table).toContain('O IA     3.3.3.3/32 [110/66] via 10.0.12.2');
    expect(ping(lab, computeNet(lab), 'PC', '3.3.3.3').ok).toBe(true);
    type(lab, 'R3', 'en', 'conf t', 'router ospf 1', 'default-information originate');
    expect(last(lab, 'R1', 'show ip route').output).toContain('Gateway of last resort is not set');
    type(lab, 'R3', 'default-information originate always');
    expect(last(lab, 'R1', 'show ip route').output).toContain('O E2*    0.0.0.0/0 [110/1] via 10.0.12.2');
  });

  it('does not preempt a designated router until it fails', () => {
    const lab = buildState(routers);
    expect(last(lab, 'R1', 'en', 'show ip ospf neighbor').output).toContain('FULL/DR');
    type(lab, 'R1', 'conf t', 'int fa0/0', 'ip ospf priority 255', 'end');
    expect(last(lab, 'R1', 'show ip ospf neighbor').output).toContain('FULL/DR');
    expect(last(lab, 'R2', 'en', 'clear ip ospf process').prompt).toContain('Reset ALL OSPF');
    type(lab, 'R2', 'yes');
    expect(last(lab, 'R1', 'show ip ospf neighbor').output).toContain('FULL/BDR');
  });

  it('forms no adjacency across an area mismatch and keeps the router ID until the process restarts', () => {
    const lab = buildState(routers);
    expect(last(lab, 'R1', 'en', 'conf t', 'router ospf 1', 'router-id 9.9.9.9').output).toContain('clear ip ospf process');
    expect(last(lab, 'R1', 'do show ip protocols').output).toContain('1.1.1.1');
    type(lab, 'R1', 'network 10.0.12.0 0.0.0.255 area 5');
    expect(last(lab, 'R1', 'do show ip route ospf').output).not.toContain('via');
  });

  it('uses floating static routes only when the better route disappears', () => {
    const lab = buildState(routers);
    type(lab, 'R1', 'en', 'conf t', 'no router ospf 1', 'ip route 0.0.0.0 0.0.0.0 10.0.12.2', 'ip route 0.0.0.0 0.0.0.0 192.168.1.10 6', 'end');
    expect(last(lab, 'R1', 'show ip route static').output).toContain('[1/0] via 10.0.12.2');
    type(lab, 'R1', 'conf t', 'int fa0/0', 'shutdown', 'end');
    expect(last(lab, 'R1', 'show ip route static').output).toContain('[6/0] via 192.168.1.10');
    expect(last(lab, 'R1', 'conf t', 'ip route 10.9.9.1 255.255.255.0 10.0.12.2').output).toContain('Inconsistent address');
  });

  it('needs a return path', () => {
    const lab = buildState(routers);
    type(lab, 'R3', 'en', 'conf t', 'router ospf 1', 'no network 10.0.23.0 0.0.0.3 area 1');
    expect(ping(lab, computeNet(lab), 'PC', '10.0.23.1').ok).toBe(false);
  });
});

describe('services and filtering', () => {
  const service = (): LabState => buildState({
    devices: [
      { id: 'GW', kind: 'router', access: 'full', ports: ['Fa0/0', 'Fa0/1'], config: ['ip domain-name lab.test', 'ip dns server', 'ip host web.lab.test 203.0.113.9', 'int fa0/0', 'ip address 10.1.1.1 255.255.255.0', 'no shut', 'int fa0/1', 'ip address 203.0.113.1 255.255.255.0', 'no shut'] },
      { id: 'PC', kind: 'host', access: 'full', host: { dhcp: true } },
      { id: 'WEB', kind: 'server', access: 'full', host: { address: '203.0.113.9', mask: '255.255.255.0', services: [80, 21] } },
    ],
    links: [['GW:Fa0/0', 'PC:Ethernet0'], ['GW:Fa0/1', 'WEB:Ethernet0']],
  });
  const lease = ['en', 'conf t', 'ip dhcp excluded-address 10.1.1.1 10.1.1.10', 'ip dhcp pool P', 'network 10.1.1.0 255.255.255.0', 'default-router 10.1.1.1', 'dns-server 10.1.1.1', 'domain-name lab.test'];

  it('leases the first free address with its options', () => {
    const lab = service();
    expect(last(lab, 'PC', 'ipconfig /renew').output).toContain('Unable to contact');
    type(lab, 'GW', ...lease);
    expect(last(lab, 'PC', 'ipconfig /renew').output).toMatch(/10\.1\.1\.11[\s\S]*10\.1\.1\.1[\s\S]*lab\.test/);
    expect(last(lab, 'GW', 'do show ip dhcp binding').output).toContain('10.1.1.11');
    expect(last(lab, 'PC', 'nslookup web').output).toContain('203.0.113.9');
  });

  it('translates only towards the outside and keeps ports unique', () => {
    const lab = service();
    lab.devices.WEB!.host!.gateway = undefined as never;
    type(lab, 'GW', ...lease);
    type(lab, 'PC', 'ipconfig /renew');
    expect(ping(lab, computeNet(lab), 'PC', '203.0.113.9').ok).toBe(false);
    type(lab, 'GW', 'access-list 10 permit 10.1.1.0 0.0.0.255', 'ip nat inside source list 10 interface fa0/1 overload', 'int fa0/0', 'ip nat inside', 'int fa0/1', 'ip nat outside');
    expect(ping(lab, computeNet(lab), 'PC', '203.0.113.9').ok).toBe(true);
    expect(last(lab, 'GW', 'do show ip nat translations').output).toContain('203.0.113.1:');
    type(lab, 'GW', 'int fa0/0', 'no ip nat inside');
    expect(ping(lab, computeNet(lab), 'PC', '203.0.113.9').ok).toBe(false);
  });

  it('applies extended ACL entries in order with an implicit deny', () => {
    const lab = service();
    lab.devices.WEB!.host!.gateway = '203.0.113.1';
    type(lab, 'GW', ...lease);
    type(lab, 'PC', 'ipconfig /renew');
    type(lab, 'GW', 'ip access-list extended IN', '10 permit tcp 10.1.1.0 0.0.0.255 host 203.0.113.9 eq www', '20 permit tcp any host 203.0.113.9 eq 21', 'int fa0/0', 'ip access-group IN in');
    const net = () => computeNet(lab);
    expect(connect(lab, net(), 'PC', '203.0.113.9', 80).ok).toBe(true);
    expect(ping(lab, net(), 'PC', '203.0.113.9').ok).toBe(false);
    expect(ftpPassive(lab, net(), 'PC', '203.0.113.9')).toMatchObject({ ok: false, stage: 'data' });
    type(lab, 'GW', 'ip access-list extended IN', '30 permit tcp any host 203.0.113.9 gt 1023');
    expect(ftpPassive(lab, net(), 'PC', '203.0.113.9').ok).toBe(true);
    expect(last(lab, 'GW', '30 deny ip any any').output).toContain('Duplicate sequence');
    type(lab, 'GW', '5 deny ip any any');
    expect(connect(lab, net(), 'PC', '203.0.113.9', 80).ok).toBe(false);
  });

  it('synchronizes NTP only with a matching trusted key', () => {
    const lab = buildState(routers);
    type(lab, 'R2', 'en', 'conf t', 'ntp authentication-key 1 md5 time', 'ntp trusted-key 1', 'ntp authenticate', 'ntp master 4');
    type(lab, 'R1', 'en', 'conf t', 'ntp authentication-key 1 md5 wrong', 'ntp trusted-key 1', 'ntp authenticate', 'ntp server 10.0.12.2 key 1');
    expect(last(lab, 'R1', 'do show ntp status').output).toContain('unsynchronized');
    type(lab, 'R1', 'ntp authentication-key 1 md5 time');
    expect(last(lab, 'R1', 'do show ntp status').output).toContain('synchronized, stratum 5, reference is 10.0.12.2');
  });

  it('asks for a key size and enables SSH version 2', () => {
    const lab = buildState(routers);
    expect(last(lab, 'R1', 'en', 'conf t', 'crypto key generate rsa').output).toContain('define a domain-name');
    expect(last(lab, 'R1', 'ip domain-name lab.test', 'crypto key generate rsa').prompt).toContain('[1024]');
    expect(last(lab, 'R1', '').output).toContain('1024 bit RSA keys');
    type(lab, 'R1', 'ip ssh version 2');
    expect(last(lab, 'R1', 'do show ip ssh').output).toContain('version 2.0');
  });
});

describe('address helpers', () => {
  it('normalizes equivalent IPv6 and VLAN list notations', () => {
    for (const text of ['2001:DB8:B::2', '2001:db8:b:0:0:0:0:2', '2001:0db8:000b::0002']) expect(formatIp6(parseIp6(text)!)).toBe('2001:DB8:B::2');
    expect(parseIp6('2001:::1')).toBeNull();
    expect(formatVlanList([5, 3, 4, 10, 1])).toBe('1,3-5,10');
  });
});
