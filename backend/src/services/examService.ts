import { questionRepository } from '../repositories/questionRepository';
import { examRepository, StoredAttempt } from '../repositories/examRepository';
import { labRepository } from '../repositories/labRepository';
import { topicRepository } from '../repositories/topicRepository';
import { env } from '../config/env';
import { resolveAssetPath } from '../config/dataPaths';
import { ensureCleanPicture } from './pictures/questionPicture';
import { AppError, NotFoundError, ValidationError } from '../types/api';
import { DragDropPairDTO } from '../types/domain';
import { CCNA_DOMAIN_LABELS, CCNA_DOMAINS, isCcnaDomain } from '../utils/ccnaDomains';
import { calculateExamScore } from '../utils/scoring';
import { shuffle } from '../utils/shuffle';
import { validateDragDropResponse } from './convertedExam/questionParsing';
import {
  buildSnapshot,
  earnedFraction,
  evaluateAttemptQuestion,
  isAnswered,
  readOptions,
  readSnapshot,
  toActiveQuestionDto,
  toReviewQuestionDto,
} from './exam/attemptSnapshots';
import { scoringIssues } from './questionEligibility';
import { toEligibilityInput } from './questionService';

export type AttemptImageKind = 'exhibit' | 'picture' | 'question-image' | 'answer-image';

export interface DomainResult {
  domain: string;
  label: string;
  total: number;
  /** Fully correct items. */
  correct: number;
  /** Points including partial lab credit; absent in results stored before labs existed. */
  earned?: number;
  answered: number;
  percentage: number;
}

/** Removes floating-point noise from sums of partial credit. */
const roundPoints = (value: number) => Number(value.toFixed(6));

/** Per-domain breakdown of a scored attempt (questions without a domain are grouped). */
export function computeDomainResults(questions: StoredAttempt['questions'], correctness: Map<string, boolean>, earned: Map<string, number> = new Map()): DomainResult[] {
  const results = new Map<string, DomainResult & { earned: number }>();
  for (const question of questions) {
    const domain = readSnapshot(question.questionSnapshot).domain ?? 'UNASSIGNED';
    const entry = results.get(domain) ?? {
      domain,
      label: isCcnaDomain(domain) ? CCNA_DOMAIN_LABELS[domain] : 'Unassigned',
      total: 0,
      correct: 0,
      earned: 0,
      answered: 0,
      percentage: 0,
    };
    entry.total += 1;
    if (correctness.get(question.id)) entry.correct += 1;
    entry.earned += earned.get(question.id) ?? (correctness.get(question.id) ? 1 : 0);
    if (isAnswered(question)) entry.answered += 1;
    results.set(domain, entry);
  }
  const order = [...CCNA_DOMAINS, 'UNASSIGNED'] as string[];
  return [...results.values()]
    .map((entry) => ({ ...entry, earned: roundPoints(entry.earned), percentage: Number(((roundPoints(entry.earned) / entry.total) * 100).toFixed(2)) }))
    .sort((a, b) => order.indexOf(a.domain) - order.indexOf(b.domain));
}

export function toAttemptDto(attempt: StoredAttempt) {
  const completed = attempt.status === 'COMPLETED';
  // A running mock exam only reveals questions up to the current one.
  const visible = !completed && attempt.mode === 'MOCK'
    ? attempt.questions.filter((question) => question.position <= attempt.currentPosition)
    : attempt.questions;
  return {
    id: attempt.id,
    mode: attempt.mode,
    status: attempt.status,
    totalQuestions: attempt.totalQuestions,
    answeredCount: attempt.questions.filter(isAnswered).length,
    currentPosition: attempt.currentPosition,
    deadlineAt: attempt.deadlineAt,
    durationMinutes: attempt.durationMinutes,
    domainQuotas: attempt.domainQuotas,
    domainResults: completed ? attempt.domainResults : null,
    autoSubmitted: Boolean(completed && attempt.deadlineAt && attempt.completedAt && attempt.completedAt.getTime() >= attempt.deadlineAt.getTime()),
    correctAnswers: attempt.correctAnswers,
    missedAnswers: attempt.missedAnswers,
    labCount: attempt.labCount,
    earnedPoints: completed ? attempt.earnedPoints ?? attempt.correctAnswers : null,
    percentage: attempt.percentage,
    score: attempt.score,
    passed: attempt.passed,
    startedAt: attempt.startedAt,
    completedAt: attempt.completedAt,
    questions: visible.map((question) => completed
      ? toReviewQuestionDto(question)
      : toActiveQuestionDto(question, attempt.mode === 'MOCK' && question.position < attempt.currentPosition)),
  };
}

/** Requirement names can name the solution, so earlier lab results stay closed while a mock with labs runs. */
export async function withholdLabResults<T extends { questions: ReturnType<typeof toAttemptDto>['questions'] }>(dto: T): Promise<T> {
  if (!dto.questions.some((question) => 'lab' in question && question.lab) || !(await labRepository.liveMockWithLabs(new Date()))) return dto;
  return { ...dto, questions: dto.questions.map((question) => ('lab' in question && question.lab ? { ...question, lab: { ...question.lab, objectives: [], withheld: true } } : question)) };
}

export function isExpired(attempt: Pick<StoredAttempt, 'status' | 'deadlineAt'>, now = new Date()): boolean {
  return attempt.status === 'IN_PROGRESS' && attempt.deadlineAt !== null && attempt.deadlineAt.getTime() <= now.getTime();
}

/** Loads an attempt, finalizing it first if its server deadline has passed. */
export async function loadAttemptWithExpiry(attemptId: string) {
  const attempt = await examRepository.findById(attemptId);
  if (!attempt) throw new NotFoundError(`Exam attempt ${attemptId} was not found`);
  return isExpired(attempt) ? finalizeAttempt(attemptId) : attempt;
}

export interface AnswerSubmission {
  selectedOptionLabels?: string[];
  dragDropResponse?: DragDropPairDTO[];
}

/** Validates a submission against the snapshot and returns the normalized values to store. */
export function normalizeSubmission(question: StoredAttempt['questions'][number], submission: AnswerSubmission) {
  const snapshot = readSnapshot(question.questionSnapshot);
  if (snapshot.questionType === 'LAB') throw new ValidationError('Labs are answered at their consoles, not with an answer');
  if (snapshot.questionType === 'DRAG_AND_DROP') {
    if (submission.selectedOptionLabels && submission.selectedOptionLabels.length > 0) {
      throw new ValidationError('Drag-and-drop questions take dragDropResponse, not selectedOptionLabels');
    }
    const pairs = submission.dragDropResponse ?? [];
    if (!snapshot.dragDrop) throw new ValidationError('This question has no drag-and-drop definition');
    const problem = validateDragDropResponse(snapshot.dragDrop, pairs);
    if (problem) throw new ValidationError(`Invalid drag-and-drop response: ${problem}`);
    return { selectedOptionLabels: [] as string[], response: pairs };
  }

  if (submission.dragDropResponse && submission.dragDropResponse.length > 0) {
    throw new ValidationError('Choice questions take selectedOptionLabels, not dragDropResponse');
  }
  const normalized = (submission.selectedOptionLabels ?? []).map((label) => label.trim().toUpperCase()).filter(Boolean);
  if (new Set(normalized).size !== normalized.length) {
    throw new ValidationError('selectedOptionLabels must not contain duplicates');
  }
  const validLabels = new Set(readOptions(question.optionsSnapshot).map((option) => option.label));
  const invalid = normalized.filter((label) => !validLabels.has(label));
  if (invalid.length > 0) throw new ValidationError(`Invalid answer option(s): ${invalid.join(', ')}`);
  if (snapshot.questionType === 'SINGLE_CHOICE' && normalized.length > 1) {
    throw new ValidationError('SINGLE_CHOICE questions accept at most one selected option');
  }
  return { selectedOptionLabels: normalized, response: null };
}

/**
 * Scores every question and closes the attempt exactly once. Runs under the attempt's row
 * lock, after any open lab has been graded, so late writes cannot slip in between.
 */
export async function finalizeAttempt(attemptId: string) {
  const completed = await examRepository.completeAttempt(attemptId, (attempt) => {
    const questionUpdates = attempt.questions.map((question) => ({ id: question.id, isCorrect: evaluateAttemptQuestion(question), earnedFraction: earnedFraction(question) }));
    const correctAnswers = questionUpdates.filter((question) => question.isCorrect).length;
    const earnedPoints = roundPoints(questionUpdates.reduce((sum, question) => sum + question.earnedFraction, 0));
    const score = calculateExamScore(correctAnswers, attempt.totalQuestions, env.PASSING_SCORE, earnedPoints);
    const domainResults = computeDomainResults(attempt.questions, new Map(questionUpdates.map((item) => [item.id, item.isCorrect])), new Map(questionUpdates.map((item) => [item.id, item.earnedFraction])));
    return { ...score, earnedPoints, questionUpdates, domainResults };
  });
  if (!completed) throw new NotFoundError(`Exam attempt ${attemptId} was not found`);
  return completed;
}

export const examService = {
  async startExam(params: {
    topicIds: string[];
    questionCount: number | 'ALL';
    randomizeQuestions: boolean;
    randomizeAnswers: boolean;
  }) {
    const uniqueTopicIds = [...new Set(params.topicIds)];
    if (uniqueTopicIds.length === 0) throw new ValidationError('Select at least one topic');

    const topics = await topicRepository.findByIds(uniqueTopicIds);
    if (topics.length !== uniqueTopicIds.length) {
      const found = new Set(topics.map((topic) => topic.id));
      throw new NotFoundError('One or more selected topics do not exist', {
        missingTopicIds: uniqueTopicIds.filter((id) => !found.has(id)),
      });
    }

    const availableQuestions = (await questionRepository.findByTopicIds(uniqueTopicIds))
      .filter((question) => scoringIssues(toEligibilityInput(question)).length === 0);
    const available = availableQuestions.length;
    if (available === 0) {
      throw new ValidationError('The selected topics do not contain any questions', { available: 0 });
    }

    const requested = params.questionCount === 'ALL' ? available : params.questionCount;
    if (requested > available) {
      throw new ValidationError(`Only ${available} question(s) are available for the selected topics`, {
        available,
        requested,
      });
    }

    const source = params.randomizeQuestions ? shuffle(availableQuestions) : [...availableQuestions];
    const snapshots = source.slice(0, requested).map((question, index) => buildSnapshot(question, index + 1, params.randomizeAnswers));

    const attempt = await examRepository.createAttempt({
      mode: 'PRACTICE',
      totalQuestions: snapshots.length,
      randomizeQuestions: params.randomizeQuestions,
      randomizeAnswers: params.randomizeAnswers,
      questions: snapshots,
    });
    return toAttemptDto(attempt);
  },

  async getAttempt(id: string) {
    return withholdLabResults(toAttemptDto(await loadAttemptWithExpiry(id)));
  },

  async getActiveAttempt() {
    const attempt = await examRepository.findLatestInProgress('PRACTICE');
    return attempt ? toAttemptDto(attempt) : null;
  },

  async listHistory() {
    return examRepository.listCompleted();
  },

  async submitAnswer(attemptId: string, attemptQuestionId: string, submission: AnswerSubmission) {
    const attempt = await examRepository.findById(attemptId);
    if (!attempt) throw new NotFoundError(`Exam attempt ${attemptId} was not found`);
    if (attempt.mode === 'MOCK') {
      throw new AppError('USE_MOCK_ENDPOINT', 'Mock exam answers are saved through /api/mock-exams', 409);
    }
    if (attempt.status !== 'IN_PROGRESS') {
      throw new AppError('EXAM_COMPLETED', 'Completed exam attempts cannot be modified', 409);
    }

    const question = attempt.questions.find((item) => item.id === attemptQuestionId);
    if (!question) throw new NotFoundError('The requested question does not belong to this exam');
    const normalized = normalizeSubmission(question, submission);
    const updated = await examRepository.updateAnswer(attemptQuestionId, normalized.selectedOptionLabels, normalized.response);
    return toActiveQuestionDto(updated);
  },

  async finishExam(attemptId: string) {
    const attempt = await examRepository.findById(attemptId);
    if (!attempt) throw new NotFoundError(`Exam attempt ${attemptId} was not found`);
    if (attempt.mode === 'MOCK') {
      throw new AppError('USE_MOCK_ENDPOINT', 'Mock exams are submitted through /api/mock-exams', 409);
    }
    return toAttemptDto(await finalizeAttempt(attemptId));
  },

  /**
   * Resolves an image for an attempt question. Approved exhibits and the question picture
   * (header and answer choices removed) are available during the exam; the untouched
   * original page, which can highlight the answer, and the answer picture only afterwards.
   */
  async getAttemptImage(attemptId: string, attemptQuestionId: string, kind: AttemptImageKind) {
    const attempt = await loadAttemptWithExpiry(attemptId);
    const question = attempt.questions.find((item) => item.id === attemptQuestionId);
    if (!question) throw new NotFoundError('The requested question does not belong to this exam');
    if (kind !== 'exhibit' && kind !== 'picture' && attempt.status !== 'COMPLETED') {
      throw new AppError('ANSWER_LOCKED', 'Answer material is only available after the exam is completed', 403);
    }
    if (attempt.status !== 'COMPLETED' && attempt.mode === 'MOCK' && question.position > attempt.currentPosition) {
      throw new AppError('QUESTION_NOT_REACHED', 'This question has not been reached yet', 403);
    }
    const snapshot = readSnapshot(question.questionSnapshot);
    const absolute = kind === 'picture'
      ? ensureCleanPicture(snapshot.questionImagePath)
      : resolveAssetPath(kind === 'exhibit' ? snapshot.exhibitImagePath : kind === 'question-image' ? snapshot.questionImagePath : snapshot.answerImagePath);
    if (!absolute) throw new NotFoundError('No image is available for this question');
    return absolute;
  },
};
