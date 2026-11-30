import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { examRepository, StoredAttempt } from '../../repositories/examRepository';
import { questionRepository, QuestionWithRelations } from '../../repositories/questionRepository';
import { AppError, NotFoundError } from '../../types/api';
import { CCNA_DOMAINS, CcnaDomainKey, isCcnaDomain } from '../../utils/ccnaDomains';
import { buildSnapshot, toActiveQuestionDto } from '../exam/attemptSnapshots';
import {
  AnswerSubmission,
  finalizeAttempt,
  isExpired,
  loadAttemptWithExpiry,
  normalizeSubmission,
  toAttemptDto,
} from '../examService';
import { mockReasonsFor } from '../questionService';
import { checkAvailability, computeQuotas, selectByQuota } from './blueprint';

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

function requireMock(attempt: StoredAttempt) {
  if (attempt.mode !== 'MOCK') throw new AppError('NOT_A_MOCK_EXAM', 'This attempt is a practice exam, not a CCNA mock exam', 409);
  return attempt;
}

/**
 * Client view of a mock attempt. While running it contains only the current question
 * (forward-only); once completed it is the full scored review.
 */
export function toMockStateDto(attempt: StoredAttempt, now = new Date()) {
  const base = toAttemptDto(attempt);
  if (attempt.status === 'COMPLETED') return { ...base, serverNow: now.toISOString(), current: null };
  const current = attempt.questions.find((question) => question.position === attempt.currentPosition) ?? null;
  return {
    ...base,
    questions: [],
    serverNow: now.toISOString(),
    remainingSeconds: attempt.deadlineAt ? Math.max(0, Math.floor((attempt.deadlineAt.getTime() - now.getTime()) / 1000)) : null,
    current: current ? toActiveQuestionDto(current) : null,
  };
}

async function loadMock(attemptId: string) {
  return requireMock(await loadAttemptWithExpiry(attemptId));
}

export const mockExamService = {
  defaults() {
    return { durationMinutes: env.MOCK_EXAM_MINUTES, defaultQuestionCount: env.MOCK_EXAM_DEFAULT_QUESTIONS, maxQuestionCount: MOCK_MAX_QUESTIONS };
  },

  async availability(questionCount: number) {
    const pools = await loadEligiblePools();
    return { ...mockExamService.defaults(), ...checkAvailability(questionCount, countPools(pools)) };
  },

  /** Starts a timed mock. Quotas and eligibility are enforced here, never trusted from the client. */
  async start(questionCount: number) {
    const running = await examRepository.findLatestInProgress('MOCK');
    if (running) {
      const current = isExpired(running) ? await finalizeAttempt(running.id) : running;
      if (current.status === 'IN_PROGRESS') {
        throw new AppError('MOCK_IN_PROGRESS', 'A CCNA mock exam is already in progress. Resume or submit it first.', 409, { attemptId: running.id });
      }
    }

    const pools = await loadEligiblePools();
    const availability = checkAvailability(questionCount, countPools(pools));
    if (!availability.feasible) {
      throw new AppError(
        'INSUFFICIENT_QUESTIONS',
        `The question bank cannot fill a ${questionCount}-question mock. The largest feasible count is ${availability.largestFeasibleCount}.`,
        422,
        availability,
      );
    }

    const quotas = computeQuotas(questionCount);
    const selected = selectByQuota(pools, quotas);
    const snapshots = selected.map((question, index) => buildSnapshot(question, index + 1, true));
    const startedAt = new Date();
    const attempt = await examRepository.createAttempt({
      mode: 'MOCK',
      totalQuestions: snapshots.length,
      randomizeQuestions: true,
      randomizeAnswers: true,
      deadlineAt: new Date(startedAt.getTime() + env.MOCK_EXAM_MINUTES * 60_000),
      durationMinutes: env.MOCK_EXAM_MINUTES,
      domainQuotas: quotas,
      questions: snapshots,
    });
    return toMockStateDto(attempt);
  },

  async getState(attemptId: string) {
    return toMockStateDto(await loadMock(attemptId));
  },

  async getActive() {
    const running = await examRepository.findLatestInProgress('MOCK');
    if (!running) return null;
    const current = isExpired(running) ? await finalizeAttempt(running.id) : running;
    return current.status === 'IN_PROGRESS' ? toMockStateDto(current) : null;
  },

  /** Saves (or replaces) the response to the current question; earlier ones are locked. */
  async saveAnswer(attemptId: string, position: number, submission: AnswerSubmission) {
    const attempt = await loadMock(attemptId);
    if (attempt.status === 'COMPLETED') {
      throw new AppError(attempt.deadlineAt && attempt.completedAt && attempt.completedAt >= attempt.deadlineAt ? 'EXAM_EXPIRED' : 'EXAM_COMPLETED', 'This mock exam has ended; answers can no longer change', 409);
    }
    if (position !== attempt.currentPosition) {
      throw new AppError('QUESTION_LOCKED', position < attempt.currentPosition ? 'Earlier questions are locked' : 'This question has not been reached yet', 409, { currentPosition: attempt.currentPosition });
    }
    const question = attempt.questions.find((item) => item.position === position);
    if (!question) throw new NotFoundError('Question not found in this exam');
    const normalized = normalizeSubmission(question, submission);
    const saved = await examRepository.updateCurrentMockAnswer(attemptId, position, normalized.selectedOptionLabels, normalized.response, new Date());
    if (!saved) {
      // The deadline passed or another request moved on between the checks and the write.
      return toMockStateDto(await loadMock(attemptId));
    }
    return toMockStateDto(requireMock((await examRepository.findById(attemptId))!));
  },

  /**
   * Locks the current question and moves to the next; on the last question this submits.
   * Retrying with an older `fromPosition` just returns the current state.
   */
  async advance(attemptId: string, fromPosition: number, submission?: AnswerSubmission) {
    let attempt = await loadMock(attemptId);
    if (attempt.status === 'COMPLETED' || fromPosition < attempt.currentPosition) return toMockStateDto(attempt);
    if (fromPosition > attempt.currentPosition) {
      throw new AppError('QUESTION_LOCKED', 'This question has not been reached yet', 409, { currentPosition: attempt.currentPosition });
    }
    if (submission && (submission.selectedOptionLabels !== undefined || submission.dragDropResponse !== undefined)) {
      await mockExamService.saveAnswer(attemptId, fromPosition, submission);
    }
    const moved = await examRepository.advanceMock(attemptId, fromPosition, new Date());
    attempt = await loadMock(attemptId);
    if (moved && fromPosition >= attempt.totalQuestions && attempt.status === 'IN_PROGRESS') {
      attempt = requireMock(await finalizeAttempt(attemptId));
    }
    return toMockStateDto(attempt);
  },

  /** Submits the whole mock now; unanswered questions count as incorrect. Safe to retry. */
  async submit(attemptId: string) {
    await loadMock(attemptId);
    return toMockStateDto(requireMock(await finalizeAttempt(attemptId)));
  },
};

/** Finalizes timed attempts whose deadline passed while nobody was looking. */
export async function finalizeExpiredAttempts(now = new Date()) {
  const expired = await examRepository.findExpiredInProgress(now);
  for (const { id } of expired) {
    try {
      await finalizeAttempt(id);
      logger.info('Finalized expired exam attempt', { attemptId: id });
    } catch (error) {
      logger.error('Could not finalize expired exam attempt', { attemptId: id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return expired.length;
}

export function startExpirySweeper(intervalMs = 30_000) {
  const timer = setInterval(() => { void finalizeExpiredAttempts(); }, intervalMs);
  timer.unref();
  void finalizeExpiredAttempts();
  return timer;
}
