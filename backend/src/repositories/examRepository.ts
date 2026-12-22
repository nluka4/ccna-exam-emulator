import { ExamMode, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { AttemptQuestionCreateData } from '../services/exam/attemptSnapshots';
import { closeSession, lockAttempt } from '../services/labs/labSessionStore';

/** Only what attempt views need: the live lab state and the private definition stay behind. */
const labSummary = { select: { id: true, status: true, changed: true, fraction: true, grade: true, openedAt: true, completedAt: true } } satisfies Prisma.ExamAttemptQuestion$labSessionArgs;
const withQuestions = { questions: { orderBy: { position: 'asc' }, include: { labSession: labSummary } } } satisfies Prisma.ExamAttemptInclude;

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
        labCount: data.questions.filter((question) => question.lab).length,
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
            ...(question.lab ? { labSession: { create: { mode: 'MOCK' as const, labId: question.lab.labId, externalId: question.lab.externalId, definitionVersion: question.lab.version, definition: question.lab.definition as Prisma.InputJsonValue, state: question.lab.state as Prisma.InputJsonValue } } } : {}),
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
        labCount: true,
        earnedPoints: true,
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
    return prisma.$transaction(async (tx) => {
      // Serialized with Next, submit and expiry, which take the same row lock.
      await lockAttempt(tx, attemptId);
      const result = await tx.examAttemptQuestion.updateMany({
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
    });
  },

  /** Locks the current mock question and moves forward. Returns false if another request already did. */
  advanceMock(attemptId: string, fromPosition: number, now: Date) {
    return prisma.$transaction(async (tx) => {
      const moved = await tx.examAttempt.updateMany({
        where: { id: attemptId, status: 'IN_PROGRESS', currentPosition: fromPosition, deadlineAt: { gt: now } },
        data: { currentPosition: fromPosition + 1 },
      });
      if (moved.count !== 1) return false;
      const question = await tx.examAttemptQuestion.findUniqueOrThrow({ where: { attemptId_position: { attemptId, position: fromPosition } }, select: { id: true, labSession: { select: { id: true } } } });
      // Leaving a lab grades its last accepted state and closes it for good.
      const lab = question.labSession ? await closeSession(tx, question.labSession.id, now) : null;
      await tx.examAttemptQuestion.update({ where: { id: question.id }, data: { lockedAt: now, ...(lab ? { answeredAt: lab.changed ? now : null } : {}) } });
      return true;
    }, { timeout: 20_000 });
  },

  /**
   * Completes an attempt exactly once. The attempt row is locked first, so a concurrent or
   * repeated finalization (timer expiry + manual submit) waits and then finds it completed.
   */
  completeAttempt(
    attemptId: string,
    evaluate: (attempt: StoredAttempt) => {
      correctAnswers: number;
      missedAnswers: number;
      earnedPoints: number;
      percentage: number;
      score: number;
      passed: boolean;
      questionUpdates: Array<{ id: string; isCorrect: boolean; earnedFraction: number }>;
      domainResults: unknown;
    },
  ): Promise<StoredAttempt | null> {
    return prisma.$transaction(async (tx) => {
      await lockAttempt(tx, attemptId);
      const stored = await tx.examAttempt.findUnique({ where: { id: attemptId }, include: withQuestions });
      if (!stored || stored.status === 'COMPLETED') return stored;
      const now = new Date();
      const closedAt = stored.deadlineAt && stored.deadlineAt < now ? stored.deadlineAt : now;
      const openLabs = stored.questions.filter((question) => question.labSession && question.labSession.status === 'IN_PROGRESS');
      for (const question of openLabs) {
        const lab = await closeSession(tx, question.labSession!.id, closedAt);
        await tx.examAttemptQuestion.update({ where: { id: question.id }, data: { answeredAt: lab.changed ? closedAt : null } });
      }
      const attempt = openLabs.length > 0 ? await tx.examAttempt.findUniqueOrThrow({ where: { id: attemptId }, include: withQuestions }) : stored;
      const result = evaluate(attempt);
      for (const item of result.questionUpdates) {
        await tx.examAttemptQuestion.update({ where: { id: item.id }, data: { isCorrect: item.isCorrect, earnedFraction: item.earnedFraction, lockedAt: now } });
      }
      return tx.examAttempt.update({
        where: { id: attemptId },
        data: {
          status: 'COMPLETED',
          completedAt: now,
          correctAnswers: result.correctAnswers,
          missedAnswers: result.missedAnswers,
          earnedPoints: result.earnedPoints,
          percentage: result.percentage,
          score: result.score,
          passed: result.passed,
          domainResults: result.domainResults as Prisma.InputJsonValue,
        },
        include: withQuestions,
      });
    }, { timeout: 30_000 });
  },
};
