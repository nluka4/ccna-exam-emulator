import { describe, expect, it } from 'vitest';
import { checkAvailability, computeQuotas, largestFeasibleCount, quotasFit, selectByQuota } from '../src/services/mock/blueprint';
import { CCNA_DOMAINS, CcnaDomainKey } from '../src/utils/ccnaDomains';

const eligibleAll = (value: number) => Object.fromEntries(CCNA_DOMAINS.map((domain) => [domain, value])) as Record<CcnaDomainKey, number>;

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe('blueprint quotas (largest remainder)', () => {
  it('matches the published weights exactly for 100 questions', () => {
    expect(computeQuotas(100)).toEqual({
      NETWORK_FUNDAMENTALS: 20,
      NETWORK_ACCESS: 20,
      IP_CONNECTIVITY: 25,
      IP_SERVICES: 10,
      SECURITY_FUNDAMENTALS: 15,
      AUTOMATION_PROGRAMMABILITY: 10,
    });
  });

  it('distributes remainders by size, then weight, then blueprint order', () => {
    // 7: floors 1/1/1/0/1/0, remainders IPC .75 > IPS .70 = AUTO .70 (tie → blueprint order).
    expect(computeQuotas(7)).toEqual({
      NETWORK_FUNDAMENTALS: 1, NETWORK_ACCESS: 1, IP_CONNECTIVITY: 2, IP_SERVICES: 1, SECURITY_FUNDAMENTALS: 1, AUTOMATION_PROGRAMMABILITY: 1,
    });
    // 3: IPC .75, then NF .60 and NA .60 (equal weight → blueprint order).
    expect(computeQuotas(3)).toEqual({
      NETWORK_FUNDAMENTALS: 1, NETWORK_ACCESS: 1, IP_CONNECTIVITY: 1, IP_SERVICES: 0, SECURITY_FUNDAMENTALS: 0, AUTOMATION_PROGRAMMABILITY: 0,
    });
  });

  it('always sums to the requested total and is deterministic', () => {
    for (let total = 0; total <= 300; total += 1) {
      const quotas = computeQuotas(total);
      expect(Object.values(quotas).reduce((sum, value) => sum + value, 0)).toBe(total);
      expect(computeQuotas(total)).toEqual(quotas);
    }
  });
});

describe('availability and shortages', () => {
  it('reports deficits per domain and the largest feasible count', () => {
    const eligible = { ...eligibleAll(40), AUTOMATION_PROGRAMMABILITY: 5 };
    const availability = checkAvailability(100, eligible);
    expect(availability.feasible).toBe(false);
    expect(availability.domains.find((domain) => domain.domain === 'AUTOMATION_PROGRAMMABILITY')).toMatchObject({ required: 10, eligible: 5, deficit: 5 });
    const largest = availability.largestFeasibleCount;
    expect(largest).toBeGreaterThan(0);
    expect(largest).toBeLessThan(100);
    expect(quotasFit(computeQuotas(largest), eligible)).toBe(true);
    expect(quotasFit(computeQuotas(largest + 1), eligible)).toBe(false);
  });

  it('is feasible when every domain has enough questions', () => {
    const availability = checkAvailability(100, eligibleAll(25));
    expect(availability.feasible).toBe(true);
    expect(availability.largestFeasibleCount).toBe(100);
  });

  it('returns 0 when even one question cannot be placed', () => {
    expect(largestFeasibleCount(100, eligibleAll(0))).toBe(0);
  });
});

describe('random selection without replacement', () => {
  it('draws exactly the quota from each domain with no duplicates', () => {
    const pools = Object.fromEntries(CCNA_DOMAINS.map((domain) => [domain, Array.from({ length: 30 }, (_, index) => `${domain}-${index}`)])) as Record<CcnaDomainKey, string[]>;
    const quotas = computeQuotas(100);
    const picked = selectByQuota(pools, quotas, seeded(42));
    expect(picked).toHaveLength(100);
    expect(new Set(picked).size).toBe(100);
    for (const domain of CCNA_DOMAINS) expect(picked.filter((id) => id.startsWith(`${domain}-`))).toHaveLength(quotas[domain]);
    // Interleaved, not grouped by domain.
    expect(picked.slice(0, 20).every((id) => id.startsWith('NETWORK_FUNDAMENTALS-'))).toBe(false);
  });

  it('refuses to select when a pool is short', () => {
    const pools = Object.fromEntries(CCNA_DOMAINS.map((domain) => [domain, ['only-one']])) as Record<CcnaDomainKey, string[]>;
    expect(() => selectByQuota(pools, computeQuotas(100))).toThrow(/Not enough/);
  });
});
