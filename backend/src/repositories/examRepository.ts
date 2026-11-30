import { ExamMode, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AttemptQuestionCreateData } from '../services/exam/attemptSnapshots';

const withQuestions = { questions: { orderBy: { position: 'asc' } } } satisfies Prisma.ExamAttemptInclude;

export type StoredAttempt = Prisma.ExamAttemptGetPayload<{ include: typeof withQuestions }>;

export const examRepository = {
  createAttempt(data: {
    mode: ExamMode;
    totalQuestions: number;
    randomizeQuestions: boolean;
    randomizeAnswers: boolean;
    deadlineAt?: Date | null;
    durationMinutes?: number | null;
    domainQuotas?: unknown;
    questions: AttemptQuestionCreateData[];
  }) {
    return prisma.examAttempt.create({
      data: {
        mode: data.mode,
        totalQuestions: data.totalQuestions,
        randomizeQuestions: data.randomizeQuestions,
        randomizeAnswers: data.randomizeAnswers,
        deadlineAt: data.deadlineAt ?? null,
        durationMinutes: data.durationMinutes ?? null,
        domainQuotas: data.domainQuotas === undefined ? Prisma.JsonNull : (data.domainQuotas as Prisma.InputJsonValue),
        questions: {
          create: data.questions.map((question) => ({
            questionId: question.questionId,
            position: question.position,
            questionSnapshot: question.questionSnapshot as unknown as Prisma.InputJsonValue,
            optionsSnapshot: question.optionsSnapshot as unknown as Prisma.InputJsonValue,
            correctAnswersSnapshot: question.correctAnswersSnapshot as unknown as Prisma.InputJsonValue,
            explanationSnapshot: question.explanationSnapshot,
          })),
        },
      },
      include: withQuestions,
    });
  },

  findById(id: string) {
    return prisma.examAttempt.findUnique({ where: { id }, include: withQuestions });
  },

  findLatestInProgress(mode?: ExamMode) {
    return prisma.examAttempt.findFirst({
      where: { status: 'IN_PROGRESS', ...(mode ? { mode } : {}) },
      orderBy: { startedAt: 'desc' },
      include: withQuestions,
    });
  },

  /** In-progress timed attempts whose server deadline has passed. */
  findExpiredInProgress(now: Date) {
    return prisma.examAttempt.findMany({
      where: { status: 'IN_PROGRESS', deadlineAt: { lte: now } },
      select: { id: true },
    });
  },

  listCompleted() {
    return prisma.examAttempt.findMany({
      where: { status: 'COMPLETED' },
      orderBy: { completedAt: 'desc' },
      select: {
        id: true,
        mode: true,
        completedAt: true,
        totalQuestions: true,
        correctAnswers: true,
        missedAnswers: true,
        percentage: true,
        score: true,
        passed: true,
      },
    });
  },

  updateAnswer(attemptQuestionId: string, selectedOptionLabels: string[], response: unknown) {
    const answered = selectedOptionLabels.length > 0 || (Array.isArray(response) && response.length > 0);
    return prisma.examAttemptQuestion.update({
      where: { id: attemptQuestionId },
      data: {
        selectedOptionLabels: selectedOptionLabels as Prisma.InputJsonValue,
        response: response === null ? Prisma.JsonNull : (response as Prisma.InputJsonValue),
        answeredAt: answered ? new Date() : null,
      },
    });
  },

  /**
   * Saves the response of the CURRENT mock question only. The conditions are part of the
   * update itself, so a concurrent "Next" or expiry can never let a locked answer change.
   */
  async updateCurrentMockAnswer(attemptId: string, position: number, selectedOptionLabels: string[], response: unknown, now: Date) {
    const answered = selectedOptionLabels.length > 0 || (Array.isArray(response) && response.length > 0);
    const result = await prisma.examAttemptQuestion.updateMany({
      where: {
        attemptId,
        position,
        lockedAt: null,
        attempt: { is: { status: 'IN_PROGRESS', currentPosition: position, deadlineAt: { gt: now } } },
      },
      data: {
        selectedOptionLabels: selectedOptionLabels as Prisma.InputJsonValue,
        response: response === null ? Prisma.JsonNull : (response as Prisma.InputJsonValue),
        answeredAt: answered ? now : null,
      },
    });
    return result.count === 1;
  },

  /** Locks the current mock question and moves forward. Returns false if another request already did. */
  advanceMock(attemptId: string, fromPosition: number, now: Date) {
    return prisma.$transaction(async (tx) => {
      const moved = await tx.examAttempt.updateMany({
        where: { id: attemptId, status: 'IN_PROGRESS', currentPosition: fromPosition, deadlineAt: { gt: now } },
        data: { currentPosition: fromPosition + 1 },
      });
      if (moved.count !== 1) return false;
      await tx.examAttemptQuestion.updateMany({ where: { attemptId, position: fromPosition }, data: { lockedAt: now } });
      return true;
    });
  },

  /**
   * Completes an attempt exactly once. The status flip is a conditional update, so a
   * concurrent or repeated finalization (timer expiry + manual submit) is harmless.
   */
  completeAttempt(
    attemptId: string,
    result: {
      correctAnswers: number;
      missedAnswers: number;
      percentage: number;
      score: number;
      passed: boolean;
      questionUpdates: Array<{ id: string; isCorrect: boolean }>;
      domainResults?: unknown;
    },
  ) {
    return prisma.$transaction(async (tx) => {
      const flipped = await tx.examAttempt.updateMany({
        where: { id: attemptId, status: 'IN_PROGRESS' },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
          correctAnswers: result.correctAnswers,
          missedAnswers: result.missedAnswers,
          percentage: result.percentage,
          score: result.score,
          passed: result.passed,
          ...(result.domainResults !== undefined ? { domainResults: result.domainResults as Prisma.InputJsonValue } : {}),
        },
      });
      if (flipped.count === 1) {
        for (const item of result.questionUpdates) {
          await tx.examAttemptQuestion.update({
            where: { id: item.id },
            data: { isCorrect: item.isCorrect, lockedAt: new Date() },
          });
        }
      }
      return tx.examAttempt.findUnique({ where: { id: attemptId }, include: withQuestions });
    }, { timeout: 30_000 });
  },
};
