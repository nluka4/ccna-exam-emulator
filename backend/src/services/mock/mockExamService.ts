import { env } from '../../config/env';
import { questionRepository, QuestionWithRelations } from '../../repositories/questionRepository';
import { CCNA_DOMAINS, CcnaDomainKey, isCcnaDomain } from '../../utils/ccnaDomains';
import { mockReasonsFor } from '../questionService';
import { checkAvailability } from './blueprint';

export const MOCK_MAX_QUESTIONS = 500;

/** Eligible questions grouped by blueprint domain (existing course + imported questions). */
export async function loadEligiblePools() {
  const pools = Object.fromEntries(CCNA_DOMAINS.map((domain) => [domain, [] as QuestionWithRelations[]])) as Record<CcnaDomainKey, QuestionWithRelations[]>;
  for (const question of await questionRepository.findWithDomain()) {
    if (!isCcnaDomain(question.domain)) continue;
    if (mockReasonsFor(question).length > 0) continue;
    pools[question.domain].push(question);
  }
  return pools;
}

export function countPools(pools: Record<CcnaDomainKey, QuestionWithRelations[]>) {
  return Object.fromEntries(CCNA_DOMAINS.map((domain) => [domain, pools[domain].length])) as Record<CcnaDomainKey, number>;
}

export const mockExamService = {
  defaults() {
    return { durationMinutes: env.MOCK_EXAM_MINUTES, defaultQuestionCount: env.MOCK_EXAM_DEFAULT_QUESTIONS, maxQuestionCount: MOCK_MAX_QUESTIONS };
  },

  async availability(questionCount: number) {
    const pools = await loadEligiblePools();
    return { ...mockExamService.defaults(), ...checkAvailability(questionCount, countPools(pools)) };
  },
};
