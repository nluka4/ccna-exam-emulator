/**
 * CCNA 200-301 v1.1 exam blueprint domains and helpers for mapping course days
 * and imported category text onto them.
 */
export const CCNA_DOMAINS = [
  'NETWORK_FUNDAMENTALS',
  'NETWORK_ACCESS',
  'IP_CONNECTIVITY',
  'IP_SERVICES',
  'SECURITY_FUNDAMENTALS',
  'AUTOMATION_PROGRAMMABILITY',
] as const;

export type CcnaDomainKey = (typeof CCNA_DOMAINS)[number];

export const CCNA_DOMAIN_LABELS: Record<CcnaDomainKey, string> = {
  NETWORK_FUNDAMENTALS: 'Network Fundamentals',
  NETWORK_ACCESS: 'Network Access',
  IP_CONNECTIVITY: 'IP Connectivity',
  IP_SERVICES: 'IP Services',
  SECURITY_FUNDAMENTALS: 'Security Fundamentals',
  AUTOMATION_PROGRAMMABILITY: 'Automation and Programmability',
};

/** Published CCNA 200-301 v1.1 blueprint weights, in percent. They sum to 100. */
export const CCNA_BLUEPRINT_WEIGHTS: Record<CcnaDomainKey, number> = {
  NETWORK_FUNDAMENTALS: 20,
  NETWORK_ACCESS: 20,
  IP_CONNECTIVITY: 25,
  IP_SERVICES: 10,
  SECURITY_FUNDAMENTALS: 15,
  AUTOMATION_PROGRAMMABILITY: 10,
};

export function isCcnaDomain(value: unknown): value is CcnaDomainKey {
  return typeof value === 'string' && (CCNA_DOMAINS as readonly string[]).includes(value);
}

function normalizeCategory(value: string): string {
  return value
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

const CATEGORY_ALIASES: Record<string, CcnaDomainKey> = {
  'network fundamentals': 'NETWORK_FUNDAMENTALS',
  'network access': 'NETWORK_ACCESS',
  'ip connectivity': 'IP_CONNECTIVITY',
  'ip services': 'IP_SERVICES',
  'security fundamentals': 'SECURITY_FUNDAMENTALS',
  'automation and programmability': 'AUTOMATION_PROGRAMMABILITY',
  'automation programmability': 'AUTOMATION_PROGRAMMABILITY',
  'network automation and programmability': 'AUTOMATION_PROGRAMMABILITY',
};

/**
 * Maps an imported category label to a blueprint domain. Only recognized labels are
 * mapped; anything ambiguous (for example an OCR fragment such as "Fundamantale")
 * returns null so it stays unassigned until corrected in the question bank.
 */
export function domainFromCategory(category: string | null | undefined): CcnaDomainKey | null {
  if (!category) return null;
  const normalized = normalizeCategory(category);
  if (!normalized) return null;
  return CATEGORY_ALIASES[normalized] ?? null;
}

/** Default blueprint domain for a Jeremy's IT Lab course day (mirrors the data migration). */
export function domainForCourseDay(day: number): CcnaDomainKey | null {
  if ([11, 12, 24, 25, 26, 27, 28, 29].includes(day)) return 'IP_CONNECTIVITY';
  if (day >= 1 && day <= 15) return 'NETWORK_FUNDAMENTALS';
  if (day >= 16 && day <= 23) return 'NETWORK_ACCESS';
  if (day >= 30 && day <= 33) return 'NETWORK_FUNDAMENTALS';
  if (day === 34 || day === 35) return 'SECURITY_FUNDAMENTALS';
  if (day === 36) return 'NETWORK_ACCESS';
  if (day >= 37 && day <= 47) return 'IP_SERVICES';
  if (day >= 48 && day <= 51) return 'SECURITY_FUNDAMENTALS';
  if (day >= 52 && day <= 55) return 'NETWORK_FUNDAMENTALS';
  if (day === 56 || day === 58) return 'NETWORK_ACCESS';
  if (day === 57) return 'SECURITY_FUNDAMENTALS';
  if (day >= 59 && day <= 63) return 'AUTOMATION_PROGRAMMABILITY';
  return null;
}
