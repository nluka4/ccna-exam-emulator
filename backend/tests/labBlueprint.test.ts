import { describe, expect, it } from 'vitest';
import { allocateLabs, checkAvailability, computeQuotas, labBounds, presetLabCount, recommendLabCount, spreadLabs } from '../src/services/mock/blueprint';
import { calculateExamScore } from '../src/utils/scoring';
import { CCNA_DOMAINS, CcnaDomainKey } from '../src/utils/ccnaDomains';

type Counts = Record<CcnaDomainKey, number>;
const counts = (value: number, changes: Partial<Counts> = {}) => ({ ...Object.fromEntries(CCNA_DOMAINS.map((domain) => [domain, value])), ...changes }) as Counts;
const sum = (value: Counts) => CCNA_DOMAINS.reduce((total, domain) => total + value[domain], 0);
const LABS = counts(0, { NETWORK_FUNDAMENTALS: 1, NETWORK_ACCESS: 6, IP_CONNECTIVITY: 5, IP_SERVICES: 6, SECURITY_FUNDAMENTALS: 2 });

describe('mixed mock composition', () => {
  it.each([[75, 71], [74, 70]])('puts 4 labs inside a %i item mock and keeps the blueprint', (total, theoryCount) => {
    const theory = counts(60);
    expect(recommendLabCount(total, theory, LABS, 4)).toBe(4);
    expect(checkAvailability(total, theory, LABS, 4)).toMatchObject({ feasible: true, problem: null });
    const quotas = computeQuotas(total);
    for (let run = 0; run < 200; run += 1) {
      const share = allocateLabs(4, quotas, theory, LABS);
      expect(sum(share)).toBe(4);
      expect(total - sum(share)).toBe(theoryCount);
      for (const domain of CCNA_DOMAINS) expect(share[domain]).toBeLessThanOrEqual(Math.min(quotas[domain], LABS[domain]));
      expect(share.AUTOMATION_PROGRAMMABILITY).toBe(0);
    }
  });

  it('uses fewer labs in short mocks and always leaves theory', () => {
    expect([1, 2, 10, 20, 40, 74, 75, 120].map((total) => presetLabCount(total, 4))).toEqual([0, 1, 1, 2, 3, 4, 4, 4]);
  });

  it('lets labs cover a theory shortage and reports the required range', () => {
    const theory = counts(60, { NETWORK_ACCESS: 13 });
    // 75 items need 15 for Network Access; 13 are theory, so at least 2 must be labs.
    expect(labBounds(computeQuotas(75), theory, LABS).range).toEqual({ min: 2, max: 20 });
    const none = checkAvailability(75, theory, LABS, 0);
    expect(none.feasible).toBe(false);
    expect(none.alternatives).toContainEqual({ questionCount: 75, labCount: 2 });
    expect(allocateLabs(2, computeQuotas(75), theory, LABS).NETWORK_ACCESS).toBe(2);
  });

  it('explains missing labs instead of dropping them', () => {
    const few = counts(0, { IP_SERVICES: 2 });
    const result = checkAvailability(75, counts(60), few, 4);
    expect(result).toMatchObject({ feasible: false, problem: 'Only 2 labs are ready.' });
    expect(result.alternatives).toContainEqual({ questionCount: 75, labCount: 2 });
    expect(checkAvailability(75, counts(60), counts(0), 4)).toMatchObject({ feasible: false, alternatives: [{ questionCount: 75, labCount: 0 }] });
    expect(() => allocateLabs(4, computeQuotas(75), counts(60), few)).toThrow(/do not fit/);
  });

  it('offers a shorter mock when a domain is short', () => {
    const result = checkAvailability(75, counts(60, { AUTOMATION_PROGRAMMABILITY: 4 }), LABS, 4);
    expect(result.feasible).toBe(false);
    expect(result.problem).toContain('Automation');
    const [offer] = result.alternatives;
    expect(checkAvailability(offer!.questionCount, counts(60, { AUTOMATION_PROGRAMMABILITY: 4 }), LABS, offer!.labCount).feasible).toBe(true);
  });

  it('spreads labs over the sequence without losing or repeating items', () => {
    const theory = Array.from({ length: 71 }, (_, index) => `t${index}`);
    const starts = new Set<number>();
    for (let run = 0; run < 100; run += 1) {
      const sequence = spreadLabs(theory, ['l0', 'l1', 'l2', 'l3']);
      expect(new Set(sequence).size).toBe(75);
      const places = sequence.flatMap((item, index) => (item.startsWith('l') ? [index] : []));
      places.forEach((place, index) => { expect(place).toBeGreaterThanOrEqual(Math.floor((index * 75) / 4)); expect(place).toBeLessThan(Math.floor(((index + 1) * 75) / 4)); });
      starts.add(places[0]!);
    }
    expect(starts.size).toBeGreaterThan(3);
    expect(spreadLabs(['a', 'b'], [])).toEqual(['a', 'b']);
  });
});

describe('partial credit', () => {
  it('bases the percentage on earned points and keeps whole-item counts', () => {
    expect(calculateExamScore(2, 4, 825, 2.5)).toEqual({ correctAnswers: 2, missedAnswers: 2, percentage: 62.5, score: 625, passed: false });
    expect(calculateExamScore(2, 4, 825)).toMatchObject({ percentage: 50, score: 500 });
    expect(() => calculateExamScore(2, 4, 825, 1.5)).toThrow();
    expect(() => calculateExamScore(2, 4, 825, 4.5)).toThrow();
  });
});
