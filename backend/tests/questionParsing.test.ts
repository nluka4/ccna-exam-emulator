import { describe, expect, it } from 'vitest';
import {
  decodeLiteralLineBreaks,
  detectsExhibit,
  parseChoiceAnswer,
  parseChoiceOptions,
  parseDragDrop,
  repairOcrDigits,
  repairOcrText,
  scoreDragDrop,
  validateChoiceKey,
  validateDragDropResponse,
} from '../src/services/convertedExam/questionParsing';

describe('choice option parsing', () => {
  it('parses "A. text || B. text" into stable labels', () => {
    const result = parseChoiceOptions('A. All traffic, including UDP || B. HostA cannot ping || C. None');
    expect(result.issues).toEqual([]);
    expect(result.options).toEqual([
      { label: 'A', text: 'All traffic, including UDP' },
      { label: 'B', text: 'HostA cannot ping' },
      { label: 'C', text: 'None' },
    ]);
  });

  it('reports OCR-merged options instead of guessing', () => {
    const result = parseChoiceOptions('A. RouterA will check fon RouterA will check @c RouterA');
    expect(result.options).toHaveLength(1);
    expect(result.issues.join(' ')).toContain('fewer than two');
  });

  it('drops the underscore the PDF reader left where a radio button was', () => {
    const result = parseChoiceOptions('A. _ the IGRP route || B. ._ the issuing of show commands || C. Default_GW and WWW_server || D. . only the active router || E. .1Q trunk');
    expect(result.options.map((option) => option.text)).toEqual(['the IGRP route', 'the issuing of show commands', 'Default_GW and WWW_server', 'only the active router', '.1Q trunk']);
  });

  it('reports duplicate and non-consecutive labels', () => {
    expect(parseChoiceOptions('A. x || A. y').issues.join(' ')).toContain('more than once');
    expect(parseChoiceOptions('A. x || C. y').issues.join(' ')).toContain('not consecutive');
  });
});

describe('choice answer keys', () => {
  it('parses single and multiple answers', () => {
    expect(parseChoiceAnswer('C')).toEqual({ known: true, labels: ['C'], issues: [] });
    expect(parseChoiceAnswer('A, D')).toEqual({ known: true, labels: ['A', 'D'], issues: [] });
  });

  it('treats UNKNOWN as an unknown answer, never as a key', () => {
    expect(parseChoiceAnswer('UNKNOWN')).toEqual({ known: false, labels: [], issues: [] });
  });

  it('flags keys that reference missing options or the wrong cardinality', () => {
    const options = parseChoiceOptions('A. a || B. b || C. c').options;
    expect(validateChoiceKey({ questionType: 'SINGLE_CHOICE', questionText: 'Q?', options, answer: parseChoiceAnswer('D') }).join(' ')).toContain('missing option');
    expect(validateChoiceKey({ questionType: 'SINGLE_CHOICE', questionText: 'Q?', options, answer: parseChoiceAnswer('A, B') }).join(' ')).toContain('exactly one');
    expect(validateChoiceKey({ questionType: 'MULTIPLE_CHOICE', questionText: 'Q? (Select 2 choices.)', options, answer: parseChoiceAnswer('A, B, C') }).join(' ')).toContain('asks for 2');
    expect(validateChoiceKey({ questionType: 'MULTIPLE_CHOICE', questionText: 'Q? (Select 2 choices.)', options, answer: parseChoiceAnswer('A, C') })).toEqual([]);
  });
});

describe('drag-and-drop parsing', () => {
  it('parses one-to-one target mappings with unused items', () => {
    const spec = parseDragDrop(
      'ITEMS: /18 | /19 | /25 || TARGETS: 126 host addresses | 8,190 host addresses',
      '126 host addresses -> /25 || 8,190 host addresses -> /19',
    );
    expect(spec.validated).toBe(true);
    expect(spec.mode).toBe('TARGET');
    expect(spec.key).toEqual([{ targetId: 't1', itemId: 'i3' }, { targetId: 't2', itemId: 'i2' }]);
  });

  it('supports reusable items across targets', () => {
    const spec = parseDragDrop(
      'ITEMS: something you are | something you have | something you know || TARGETS: your password | your fingerprint | your PIN',
      'your password -> something you know || your fingerprint -> something you are || your PIN -> something you know',
    );
    expect(spec.validated).toBe(true);
    expect(spec.mode).toBe('TARGET');
    expect(spec.key.filter((pair) => pair.itemId === 'i3')).toHaveLength(2);
  });

  it('supports repeated targets as category groups', () => {
    const spec = parseDragDrop(
      'ITEMS: a | b | c | d || TARGETS: Subnet Address | Host Address',
      'Subnet Address -> a || Host Address -> b || Host Address -> c',
    );
    expect(spec.validated).toBe(true);
    expect(spec.mode).toBe('CATEGORY');
    expect(spec.key).toHaveLength(3);
  });

  it('supports grid targets such as "SwitchA auto / SwitchB desirable"', () => {
    const spec = parseDragDrop(
      'ITEMS: ON | PAgP | NO || TARGETS: SwitchA on / SwitchB on | SwitchA auto / SwitchB desirable | SwitchA auto / SwitchB auto',
      'SwitchA on / SwitchB on -> ON || SwitchA auto / SwitchB desirable -> PAgP || SwitchA auto / SwitchB auto -> NO',
    );
    expect(spec.validated).toBe(true);
    expect(spec.targets[1]?.text).toBe('SwitchA auto / SwitchB desirable');
  });

  it('accepts keys written as item -> target', () => {
    const spec = parseDragDrop('ITEMS: x | y || TARGETS: one | two', 'x -> one || y -> two');
    expect(spec.validated).toBe(true);
    expect(spec.key).toEqual([{ targetId: 't1', itemId: 'i1' }, { targetId: 't2', itemId: 'i2' }]);
  });

  it('keeps unmatched OCR mappings unvalidated for image review', () => {
    const spec = parseDragDrop('ITEMS: alpha | beta || TARGETS: one | two', 'one -> alpha || two -> gamma');
    expect(spec.validated).toBe(false);
    expect(spec.issues.join(' ')).toContain('do not match');
  });

  it('keeps UNKNOWN mappings unscored', () => {
    const spec = parseDragDrop('ITEMS: a | b || TARGETS: x | y', 'UNKNOWN');
    expect(spec.answerKnown).toBe(false);
    expect(spec.validated).toBe(false);
  });
});

describe('drag-and-drop scoring', () => {
  const key = [{ targetId: 't1', itemId: 'i1' }, { targetId: 't2', itemId: 'i1' }];
  it('requires the exact mapping regardless of order', () => {
    expect(scoreDragDrop(key, [{ targetId: 't2', itemId: 'i1' }, { targetId: 't1', itemId: 'i1' }])).toBe(true);
    expect(scoreDragDrop(key, [{ targetId: 't1', itemId: 'i1' }])).toBe(false);
    expect(scoreDragDrop(key, [...key, { targetId: 't3', itemId: 'i2' }])).toBe(false);
    expect(scoreDragDrop(key, [])).toBe(false);
  });

  it('validates response shape per mode', () => {
    const spec = { mode: 'TARGET' as const, items: [{ id: 'i1', text: 'a' }], targets: [{ id: 't1', text: 'x' }, { id: 't2', text: 'y' }] };
    expect(validateDragDropResponse(spec, [{ targetId: 't1', itemId: 'i1' }, { targetId: 't2', itemId: 'i1' }])).toBeNull();
    expect(validateDragDropResponse(spec, [{ targetId: 't1', itemId: 'i1' }, { targetId: 't1', itemId: 'i1' }])).toContain('duplicate');
    expect(validateDragDropResponse(spec, [{ targetId: 't9', itemId: 'i1' }])).toContain('unknown target');
    const categories = { ...spec, mode: 'CATEGORY' as const };
    expect(validateDragDropResponse(categories, [{ targetId: 't1', itemId: 'i1' }, { targetId: 't2', itemId: 'i1' }])).toContain('only once');
  });
});

describe('OCR digit repair', () => {
  it('turns the 0 that was read as @ or e back into 0', () => {
    expect(repairOcrDigits('Internet Address 10.1.1.14/30, Area @ Wait 4@, Neighbor Count is @')).toBe('Internet Address 10.1.1.14/30, Area 0 Wait 40, Neighbor Count is 0');
    expect(repairOcrDigits('line con @\nline vty @ 15')).toBe('line con 0\nline vty 0 15');
    expect(repairOcrDigits('Next @x@(@)/@x@(@)')).toBe('Next 0x0(0)/0x0(0)');
    expect(repairOcrDigits('active Fa@/1, Fae/4, Gie/1')).toBe('active Fa0/1, Fa0/4, Gi0/1');
  });

  it('keeps @ between letters and ordinary words containing e', () => {
    expect(repairOcrDigits('password eX$1mM@x and admin@example.com')).toBe('password eX$1mM@x and admin@example.com');
    expect(repairOcrDigits('Use the Serial interface; see the table')).toBe('Use the Serial interface; see the table');
  });
});

describe('text helpers', () => {
  it('turns literal \\n into line breaks and preserves indentation', () => {
    expect(decodeLiteralLineBreaks('line1\\n  indented')).toBe('line1\n  indented');
  });

  it('detects exhibit-dependent questions', () => {
    expect(detectsExhibit('Refer to the exhibit. Which route?')).toBe(true);
    expect(detectsExhibit('[Exhibit: see image] Which route?')).toBe(true);
    expect(detectsExhibit('You administer the network shown above. RouterA is a DHCP server.')).toBe(true);
    expect(detectsExhibit('You administer the OSPF network above.')).toBe(true);
    expect(detectsExhibit('You connect SwitchA and SwitchB as shown above.')).toBe(true);
    expect(detectsExhibit('You administer the network shown below: LANB Serial 0/0')).toBe(true);
    expect(detectsExhibit('Which protocol uses UDP 123?')).toBe(false);
    expect(detectsExhibit('Which statements above about OSPF areas are true?')).toBe(false);
  });
});

describe('repairOcrText', () => {
  it.each([
    ['issue the no Ildp transmit command', 'issue the no lldp transmit command'],
    ['switchport voice vian none, {vian-id | dot1p}', 'switchport voice vlan none, {vlan-id | dot1p}'],
    ['The value of the Iname key', 'The value of the lname key'],
    ['REST APls use the API', 'REST APIs use the API'],
    ['Cisco |OS, Cisco I0S and Cisco 10S 15', 'Cisco IOS, Cisco IOS and Cisco IOS 15'],
    ['an |Pv6 address', 'an IPv6 address'],
    ['Switchl#show cdp and Routeri(config)#', 'Switch1#show cdp and Router1(config)#'],
    ['Switchc, Routerc and Hostc', 'SwitchC, RouterC and HostC'],
    ['ports Fal/1 and Gil/0/1', 'ports Fa1/1 and Gi1/0/1'],
    ['Itis a floating route; itis ona switch', 'It is a floating route; it is on a switch'],
    ['adirectly attached or arecursive route', 'a directly attached or a recursive route'],
    ['AT1 line and Type7 passwords', 'A T1 line and Type 7 passwords'],
  ])('repairs %s', (input, expected) => expect(repairOcrText(input)).toBe(expected));

  it('leaves correct and undecidable text alone', () => {
    const text = 'Routers, Switches and Hosts; Switching; RouterA; types; 10 Serial ports; lldp run; Typed; attached; analysis';
    expect(repairOcrText(text)).toBe(text);
    expect(repairOcrText(repairOcrText('Itis Type7'))).toBe('It is Type 7');
  });
});
