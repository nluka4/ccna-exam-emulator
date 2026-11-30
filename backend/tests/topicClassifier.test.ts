import { describe, expect, it } from 'vitest';
import { suggestTopicDay } from '../src/services/topics/topicClassifier';

const day = (questionText: string, extra: Partial<Parameters<typeof suggestTopicDay>[0]> = {}) => suggestTopicDay({ questionText, ...extra })?.day ?? null;

describe('course day suggestions for imported questions', () => {
  it('recognises clear topics from the question wording', () => {
    expect(day('Which LACP mode must the other side of the port-channel use?')).toBe(23);
    expect(day('Which HSRP router answers ARP requests for the virtual IP address?')).toBe(29);
    expect(day('Which command enables DHCP snooping on the access switch?')).toBe(50);
    expect(day('What does an Ansible playbook describe?')).toBe(63);
    expect(day('Which encryption does WPA3-Personal use together with SAE?')).toBe(57);
    expect(day('Which HTTP method maps to the CRUD update operation in a REST API?')).toBe(61);
    expect(day('Two routes to the same prefix come from different routing protocols; which administrative distance wins?')).toBe(24);
  });

  it('separates the parts of a multi-day subject', () => {
    expect(day('Which IPv6 prefix identifies a link-local address?')).toBe(32);
    expect(day('Which command adds an ipv6 route to 2001:DB8:2::/64?')).toBe(33);
    expect(day('Which port role does RSTP give a blocked port with an alternate path to the root?')).toBe(22);
    expect(day('Where should root guard be enabled in a spanning tree topology?')).toBe(21);
  });

  it('uses the source category and answer choices as supporting evidence', () => {
    expect(day('Which of the following is correct?', { sourceCategory: 'NTP', rawOptions: 'A. ntp server || B. ntp master' })).toBe(37);
  });

  it('returns nothing when the question gives no hint', () => {
    expect(suggestTopicDay({ questionText: 'Which of the following is correct?' })).toBeNull();
    expect(suggestTopicDay({ questionText: '' })).toBeNull();
  });
});
