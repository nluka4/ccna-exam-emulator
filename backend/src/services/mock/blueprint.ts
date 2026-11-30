import { CCNA_BLUEPRINT_WEIGHTS, CCNA_DOMAIN_LABELS, CCNA_DOMAINS, CcnaDomainKey } from '../../utils/ccnaDomains';
import { shuffle } from '../../utils/shuffle';

export type DomainQuotas = Record<CcnaDomainKey, number>;

/**
 * Splits `total` questions across the blueprint with the largest-remainder method.
 * Ties on the fractional remainder go to the heavier domain, then to blueprint order,
 * so the same total always yields the same quotas.
 */
export function computeQuotas(total: number, weights: Record<CcnaDomainKey, number> = CCNA_BLUEPRINT_WEIGHTS): DomainQuotas {
  if (!Number.isInteger(total) || total < 0) throw new Error('total must be a non-negative integer');
  const weightSum = CCNA_DOMAINS.reduce((sum, domain) => sum + weights[domain], 0);
  const entries = CCNA_DOMAINS.map((domain, index) => {
    const exact = (total * weights[domain]) / weightSum;
    const floor = Math.floor(exact);
    return { domain, index, floor, remainder: exact - floor, weight: weights[domain] };
  });
  let leftover = total - entries.reduce((sum, entry) => sum + entry.floor, 0);
  const order = [...entries].sort((a, b) =>
    b.remainder - a.remainder || b.weight - a.weight || a.index - b.index);
  const quotas = Object.fromEntries(entries.map((entry) => [entry.domain, entry.floor])) as DomainQuotas;
  for (const entry of order) {
    if (leftover <= 0) break;
    quotas[entry.domain] += 1;
    leftover -= 1;
  }
  return quotas;
}

export interface DomainAvailability {
  domain: CcnaDomainKey;
  label: string;
  weight: number;
  required: number;
  eligible: number;
  deficit: number;
}

export interface MockAvailability {
  requestedCount: number;
  feasible: boolean;
  totalEligible: number;
  /** Largest question count ≤ requestedCount whose quotas the bank can satisfy (0 if none). */
  largestFeasibleCount: number;
  domains: DomainAvailability[];
}

export function quotasFit(quotas: DomainQuotas, eligible: Record<CcnaDomainKey, number>): boolean {
  return CCNA_DOMAINS.every((domain) => quotas[domain] <= eligible[domain]);
}

export function largestFeasibleCount(requested: number, eligible: Record<CcnaDomainKey, number>): number {
  for (let count = requested; count >= 1; count -= 1) {
    if (quotasFit(computeQuotas(count), eligible)) return count;
  }
  return 0;
}

export function checkAvailability(requested: number, eligible: Record<CcnaDomainKey, number>): MockAvailability {
  const quotas = computeQuotas(requested);
  const domains = CCNA_DOMAINS.map((domain) => ({
    domain,
    label: CCNA_DOMAIN_LABELS[domain],
    weight: CCNA_BLUEPRINT_WEIGHTS[domain],
    required: quotas[domain],
    eligible: eligible[domain],
    deficit: Math.max(0, quotas[domain] - eligible[domain]),
  }));
  const feasible = domains.every((domain) => domain.deficit === 0);
  return {
    requestedCount: requested,
    feasible,
    totalEligible: CCNA_DOMAINS.reduce((sum, domain) => sum + eligible[domain], 0),
    largestFeasibleCount: feasible ? requested : largestFeasibleCount(requested, eligible),
    domains,
  };
}

/**
 * Draws each domain's quota at random without replacement, then shuffles the combined
 * list so domains are interleaved. Throws if any domain is short (callers check first).
 */
export function selectByQuota<T>(pools: Record<CcnaDomainKey, T[]>, quotas: DomainQuotas, random: () => number = Math.random): T[] {
  const selected: T[] = [];
  for (const domain of CCNA_DOMAINS) {
    const pool = pools[domain];
    if (pool.length < quotas[domain]) throw new Error(`Not enough eligible questions for ${domain}`);
    selected.push(...shuffle(pool, random).slice(0, quotas[domain]));
  }
  return shuffle(selected, random);
}
