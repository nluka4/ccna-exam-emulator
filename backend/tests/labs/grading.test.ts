import { describe, expect, it } from 'vitest';
import { Check, LabDefinition, labDefinitionSchema } from '../../src/labs/definition';
import { buildState, execute, NetworkSpec } from '../../src/labs/engine/engine';
import { gradeLab, show } from '../../src/labs/grade';
import { play, verifyLab } from '../../src/labs/verify';
import { PARTIAL, SOLUTION, syntheticLab } from '../support/labFixture';

const grade = (lab: LabDefinition, lines: string[], device = 'Left') => {
  const state = buildState(lab.network);
  play(state, [{ device, commands: lines }]);
  return gradeLab(lab, state);
};
const passed = (lab: LabDefinition, lines: string[]) => grade(lab, lines).objectives.filter((item) => item.passed).map((item) => item.id);

describe('lab grading', () => {
  const lab = syntheticLab();

  it('proves the shipped example through its own command line', () => {
    expect(verifyLab(lab)).toMatchObject({ ok: true, problems: [] });
    expect(grade(lab, SOLUTION)).toMatchObject({ fraction: 1, complete: true });
  });

  it('gives nothing for an untouched lab, even where the start already satisfies a check', () => {
    expect(grade(lab, [])).toMatchObject({ attempted: false, fraction: 0 });
    expect(grade(lab, ['en', 'show run', 'wr'])).toMatchObject({ attempted: false, fraction: 0 });
  });

  it('awards weighted partial credit and explains what is missing', () => {
    const result = grade(lab, PARTIAL);
    expect(result.fraction).toBe(0.6);
    const trunk = result.objectives.find((item) => item.id === 'trunk')!;
    expect(trunk.checks.map((item) => item.passed)).toEqual([true, false]);
    expect(trunk.checks[1]!.required).toBe('trunk');
  });

  it('accepts another command order and full or abbreviated syntax', () => {
    expect(grade(lab, ['enable', 'configure terminal', 'interface range FastEthernet0/1', 'switchport mode trunk', 'interface fa 0/5', 'switchport access vlan 30', 'switchport mode access', 'vlan 30', 'name Research', 'do copy running-config startup-config', ''])).toMatchObject({ complete: true });
  });

  it('gives no credit for work that was undone, and detects changes after saving', () => {
    expect(grade(lab, [...SOLUTION, 'conf t', 'no vlan 30', 'default int fa0/5', 'int fa0/5', 'no sw mo', 'no sw acc vl', 'int fa0/1', 'no sw mo', 'end', 'wr']).fraction).toBe(0);
    expect(passed(lab, [...SOLUTION, 'conf t', 'int fa0/7', 'shutdown', 'end'])).not.toContain('saved');
  });

  it('scales restrictions with the work done', () => {
    const saved = grade(lab, [...PARTIAL, 'wr']).objectives.find((item) => item.id === 'saved')!;
    expect(saved.earned).toBeGreaterThan(0);
    expect(saved.earned).toBeLessThan(saved.weight);
  });

  it('rejects definitions that cannot be solved or are inconsistent', () => {
    expect(labDefinitionSchema.safeParse({ ...lab, objectives: [{ ...lab.objectives[0], checks: [{ kind: 'nonsense' }] }] }).success).toBe(false);
    expect(verifyLab({ ...lab, solution: [{ device: 'Left', commands: ['enable', 'frobnicate'] }] }).ok).toBe(false);
    expect(verifyLab({ ...lab, objectives: lab.objectives.map((item) => ({ ...item, task: '1' })) }).problems.join()).toContain('task 2 has no objective');
  });
});

describe('individual checks', () => {
  const network: NetworkSpec = {
    devices: [
      { id: 'R1', kind: 'router', access: 'full', ports: ['FastEthernet0/0-1'], config: ['interface Fa0/0', 'ip address 10.0.0.1 255.255.255.0', 'no shutdown'] },
      { id: 'R2', kind: 'router', access: 'full', ports: ['FastEthernet0/0-1'], config: ['interface Fa0/0', 'ip address 10.0.0.2 255.255.255.0', 'no shutdown'] },
      { id: 'S1', kind: 'switch', access: 'full', ports: ['FastEthernet0/1-4'], config: [] },
    ],
    links: [['R1:Fa0/0', 'S1:Fa0/1'], ['R2:Fa0/0', 'S1:Fa0/2']],
  };
  const check = (checks: Check[], ...input: Array<[string, string[]]>) => {
    const lab = { ...syntheticLab(), network, objectives: [{ id: 'x', task: '1', title: 'Check', weight: 10, checks }] } as LabDefinition;
    const state = buildState(network);
    for (const [device, lines] of input) for (const line of lines) execute(state, device, line);
    return gradeLab(lab, state).objectives[0]!;
  };
  const ospf = (extra: string[] = []) => ['en', 'conf t', 'router ospf 1', 'network 10.0.0.0 0.0.0.255 area 0', ...extra, 'end'];

  it('separates the current designated router from a future election', () => {
    const wanted: Check[] = [{ kind: 'reelection', roles: [['R1', 'FastEthernet0/0', 'DR']] }];
    expect(check(wanted, ['R1', ospf()], ['R2', ospf()]).passed).toBe(false);
    expect(check(wanted, ['R2', ospf()], ['R1', ospf(['int fa0/0', 'ip ospf priority 255'])]).passed).toBe(true);
  });

  it('compares IPv6 addresses by value', () => {
    const wanted: Check[] = [{ kind: 'ipv6Address', device: 'R1', port: 'FastEthernet0/0', address: '2001:DB8::1/64' }];
    expect(check(wanted, ['R1', ['en', 'conf t', 'int fa0/0', 'ipv6 address 2001:0db8:0:0::1/64']]).passed).toBe(true);
    expect(check(wanted, ['R1', ['en', 'conf t', 'int fa0/0', 'ipv6 address 2001:db8::1/126']]).passed).toBe(false);
  });

  it('accepts the last usable address of any subnet with the right size', () => {
    const wanted: Check[] = [{ kind: 'lastUsable', device: 'R1', port: 'FastEthernet0/1', network: '172.16.0.0/24', length: 29, reachableFrom: [] }];
    const set = (address: string, mask: string): [string, string[]] => ['R1', ['en', 'conf t', 'int fa0/1', `ip address ${address} ${mask}`]];
    expect(check(wanted, set('172.16.0.6', '255.255.255.248')).passed).toBe(true);
    expect(check(wanted, set('172.16.0.14', '255.255.255.248')).passed).toBe(true);
    expect(check(wanted, set('172.16.0.13', '255.255.255.248')).passed).toBe(false);
    expect(check(wanted, set('172.16.0.14', '255.255.255.240')).passed).toBe(false);
  });

  it('runs failure probes on a copy and reports unrelated changes', () => {
    const wanted: Check[] = [{ kind: 'failure', shut: [['R1', 'FastEthernet0/0']], then: [{ kind: 'ping', from: 'R1', to: '10.0.0.2', expect: false }] }, { kind: 'ping', from: 'R1', to: '10.0.0.2', expect: true }];
    expect(check(wanted, ['R1', ['en', 'conf t', 'hostname Edge']]).passed).toBe(true);
    const guard = check([{ kind: 'unchanged', devices: ['R1'], allow: ['routes'] }], ['R1', ['en', 'conf t', 'ip route 0.0.0.0 0.0.0.0 10.0.0.2', 'hostname Edge']]);
    expect(guard.passed).toBe(false);
    expect(guard.checks[0]!.actual).toContain('hostname');
  });
});

describe('required and found values', () => {
  it('read as text, not JSON', () => {
    expect(show([{ acl: '10', interface: 'Serial0/0', overload: true }])).toBe('acl 10, interface Serial0/0, overload');
    expect(show({ minutes: 0, seconds: 0 })).toBe('minutes 0, seconds 0');
    expect([show([10, 20]), show([]), show(undefined), show(false)]).toEqual(['10, 20', 'none', 'not configured', 'false']);
  });
});
