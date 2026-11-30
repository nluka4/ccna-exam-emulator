import { describe, expect, it } from 'vitest';
import { CCNA_BLUEPRINT_WEIGHTS, CCNA_DOMAINS, domainForCourseDay, domainFromCategory } from '../src/utils/ccnaDomains';

describe('CCNA blueprint domains', () => {
  it('uses the published v1.1 weights that sum to 100%', () => {
    expect(CCNA_DOMAINS.reduce((sum, domain) => sum + CCNA_BLUEPRINT_WEIGHTS[domain], 0)).toBe(100);
    expect(CCNA_BLUEPRINT_WEIGHTS.IP_CONNECTIVITY).toBe(25);
  });

  it('maps recognized category labels regardless of case, spacing and ampersands', () => {
    expect(domainFromCategory('Security Fundamentals')).toBe('SECURITY_FUNDAMENTALS');
    expect(domainFromCategory('  ip   CONNECTIVITY ')).toBe('IP_CONNECTIVITY');
    expect(domainFromCategory('Automation & Programmability')).toBe('AUTOMATION_PROGRAMMABILITY');
    expect(domainFromCategory('Automation and Programmability')).toBe('AUTOMATION_PROGRAMMABILITY');
  });

  it('leaves unmatched or empty categories unassigned', () => {
    expect(domainFromCategory('Fundamantale')).toBeNull();
    expect(domainFromCategory('')).toBeNull();
    expect(domainFromCategory(undefined)).toBeNull();
  });

  it('maps course days onto domains', () => {
    expect(domainForCourseDay(1)).toBe('NETWORK_FUNDAMENTALS');
    expect(domainForCourseDay(26)).toBe('IP_CONNECTIVITY');
    expect(domainForCourseDay(20)).toBe('NETWORK_ACCESS');
    expect(domainForCourseDay(61)).toBe('AUTOMATION_PROGRAMMABILITY');
    expect(domainForCourseDay(99)).toBeNull();
  });
});
