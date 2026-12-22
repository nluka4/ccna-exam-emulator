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
  /** Eligible theory questions. */
  eligible: number;
  /** Verified interactive labs whose reviewed primary domain is this one. */
  labs: number;
  minLabs: number;
  maxLabs: number;
  deficit: number;
}

export interface MockAvailability {
  requestedCount: number;
  labCount: number;
  feasible: boolean;
  totalEligible: number;
  totalLabs: number;
  /** Lab counts the bank can place in a mock of this length; null if none works. */
  labRange: { min: number; max: number } | null;
  /** Why the request cannot be met, in words the setup screen can show. */
  problem: string | null;
  /** Largest question count ≤ requestedCount that fits with the same number of labs (0 if none). */
  largestFeasibleCount: number;
  /** Closest valid combinations when the request cannot be met. */
  alternatives: Array<{ questionCount: number; labCount: number }>;
  domains: DomainAvailability[];
}

type DomainCounts = Record<CcnaDomainKey, number>;
const NO_LABS = Object.fromEntries(CCNA_DOMAINS.map((domain) => [domain, 0])) as DomainCounts;

/**
 * For each domain with quota Q, L ready labs and T eligible theory questions the lab share
 * lies between max(0, Q - T) and min(Q, L). Every other rule here is derived from that range.
 */
export function labBounds(quotas: DomainQuotas, theory: DomainCounts, labs: DomainCounts) {
  const bounds = Object.fromEntries(CCNA_DOMAINS.map((domain) => [domain, { min: Math.max(0, quotas[domain] - theory[domain]), max: Math.min(quotas[domain], labs[domain]) }])) as Record<CcnaDomainKey, { min: number; max: number }>;
  const possible = CCNA_DOMAINS.every((domain) => bounds[domain].min <= bounds[domain].max);
  const total = (side: 'min' | 'max') => CCNA_DOMAINS.reduce((sum, domain) => sum + bounds[domain][side], 0);
  return { bounds, range: possible ? { min: total('min'), max: total('max') } : null };
}

/** The app's preset: 4 labs in a 74 or 75 item mock, fewer in shorter ones, always leaving theory. */
export function presetLabCount(total: number, preset: number, fullLength = 75): number {
  return Math.max(0, Math.min(preset, Math.ceil((total * preset) / fullLength), total - 1));
}

/** Random split of `labCount` over the domains, within every domain's bounds. */
export function allocateLabs(labCount: number, quotas: DomainQuotas, theory: DomainCounts, labs: DomainCounts, random: () => number = Math.random): DomainQuotas {
  const { bounds, range } = labBounds(quotas, theory, labs);
  if (!range || labCount < range.min || labCount > range.max) throw new Error(`${labCount} labs do not fit the blueprint quotas`);
  const share = Object.fromEntries(CCNA_DOMAINS.map((domain) => [domain, bounds[domain].min])) as DomainQuotas;
  // One ticket per remaining place, so larger domains receive proportionally more labs.
  const tickets = shuffle(CCNA_DOMAINS.flatMap((domain) => Array.from({ length: bounds[domain].max - bounds[domain].min }, () => domain)), random);
  for (const domain of tickets.slice(0, labCount - range.min)) share[domain] += 1;
  return share;
}

/** Places each lab at a random position inside its own equal stretch of the exam. */
export function spreadLabs<T>(theory: T[], labs: T[], random: () => number = Math.random): T[] {
  const total = theory.length + labs.length;
  const positions = new Map<number, T>();
  labs.forEach((lab, index) => {
    const start = Math.floor((index * total) / labs.length);
    const end = Math.floor(((index + 1) * total) / labs.length);
    positions.set(start + Math.floor(random() * (end - start)), lab);
  });
  const rest = [...theory];
  return Array.from({ length: total }, (_, index) => positions.get(index) ?? rest.shift()!);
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

/** Largest count ≤ requested that can hold exactly `labCount` labs. */
function largestCountWithLabs(requested: number, labCount: number, theory: DomainCounts, labs: DomainCounts): number {
  for (let count = requested; count >= Math.max(1, labCount); count -= 1) {
    const { range } = labBounds(computeQuotas(count), theory, labs);
    if (range && labCount >= range.min && labCount <= range.max) return count;
  }
  return 0;
}

/** Single feasibility calculation used by the setup screen, its recommendation and exam creation. */
export function checkAvailability(requested: number, eligible: DomainCounts, labs: DomainCounts = NO_LABS, labCount = 0): MockAvailability {
  const quotas = computeQuotas(requested);
  const { bounds, range } = labBounds(quotas, eligible, labs);
  const totalLabs = CCNA_DOMAINS.reduce((sum, domain) => sum + labs[domain], 0);
  const domains = CCNA_DOMAINS.map((domain) => ({
    domain,
    label: CCNA_DOMAIN_LABELS[domain],
    weight: CCNA_BLUEPRINT_WEIGHTS[domain],
    required: quotas[domain],
    eligible: eligible[domain],
    labs: labs[domain],
    minLabs: Math.min(bounds[domain].min, bounds[domain].max),
    maxLabs: bounds[domain].max,
    // With a theory-only mock ready labs cannot fill a gap.
    deficit: Math.max(0, quotas[domain] - eligible[domain] - (labCount > 0 ? labs[domain] : 0)),
  }));
  const feasible = range !== null && labCount >= range.min && labCount <= range.max;
  const short = domains.filter((domain) => domain.deficit > 0).map((domain) => domain.label);
  const problem = feasible ? null
    : short.length > 0 ? `Not enough eligible items in: ${short.join(', ')}.`
    : range && labCount > range.max ? (totalLabs < labCount ? `Only ${totalLabs} lab${totalLabs === 1 ? ' is' : 's are'} ready.` : `The blueprint has room for at most ${range.max} of the ready labs in a ${requested}-item mock.`)
    : range ? `At least ${range.min} lab${range.min === 1 ? '' : 's'} must fill domains that lack theory questions.` : 'The question bank cannot fill this mock.';
  const alternatives: MockAvailability['alternatives'] = [];
  const largest = feasible ? requested : largestCountWithLabs(requested, labCount, eligible, labs);
  if (!feasible) {
    if (range) alternatives.push({ questionCount: requested, labCount: Math.min(Math.max(labCount, range.min), range.max) });
    if (largest > 0) alternatives.push({ questionCount: largest, labCount });
  }
  return {
    requestedCount: requested,
    labCount,
    feasible,
    totalEligible: CCNA_DOMAINS.reduce((sum, domain) => sum + eligible[domain], 0),
    totalLabs,
    labRange: range,
    problem,
    largestFeasibleCount: largest,
    alternatives,
    domains,
  };
}

/**
 * Lab count offered before the student chooses one: the preset, or the closest feasible count
 * that still leaves at least one theory question.
 */
export function recommendLabCount(requested: number, eligible: DomainCounts, labs: DomainCounts, preset: number): number {
  const wanted = presetLabCount(requested, preset);
  const { range } = labBounds(computeQuotas(requested), eligible, labs);
  return range ? Math.min(Math.max(wanted, range.min), range.max) : wanted;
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
