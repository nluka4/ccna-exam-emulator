import { CcnaDomain, QuestionType } from '../types';

export const CCNA_DOMAINS: Array<{ key: CcnaDomain; label: string; weight: number }> = [
  { key: 'NETWORK_FUNDAMENTALS', label: 'Network Fundamentals', weight: 20 },
  { key: 'NETWORK_ACCESS', label: 'Network Access', weight: 20 },
  { key: 'IP_CONNECTIVITY', label: 'IP Connectivity', weight: 25 },
  { key: 'IP_SERVICES', label: 'IP Services', weight: 10 },
  { key: 'SECURITY_FUNDAMENTALS', label: 'Security Fundamentals', weight: 15 },
  { key: 'AUTOMATION_PROGRAMMABILITY', label: 'Automation and Programmability', weight: 10 },
];

export function domainLabel(domain: string | null | undefined): string {
  if (!domain) return 'Unassigned';
  return CCNA_DOMAINS.find((entry) => entry.key === domain)?.label ?? domain;
}

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  SINGLE_CHOICE: 'Single choice',
  MULTIPLE_CHOICE: 'Multiple choice',
  DRAG_AND_DROP: 'Drag and drop',
  LAB: 'Lab',
  OTHER: 'Other',
};

export const INELIGIBLE_REASON_LABELS: Record<string, string> = {
  NO_DOMAIN: 'No domain assigned',
  UNSCORED_TYPE: 'Lab (see Labs) / other (browse only)',
  UNKNOWN_ANSWER: 'Answer unknown',
  MISSING_QUESTION_TEXT: 'Question text missing',
  INVALID_OPTIONS: 'Options could not be parsed',
  INVALID_ANSWER_KEY: 'Answer key invalid',
  DRAG_DROP_UNVALIDATED: 'Drag-and-drop mapping unvalidated',
  EXHIBIT_NOT_APPROVED: 'Exhibit not approved',
  OCR_REVIEW_PENDING: 'OCR review pending',
};

/** Image URLs from the API are server-relative ("/api/..."); prefix the API origin. */
export function assetUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  const base = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api').replace(/\/api\/?$/, '');
  return `${base}${path}`;
}
