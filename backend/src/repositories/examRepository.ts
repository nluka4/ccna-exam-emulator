<<<<<<< HEAD
import { prisma } from '../config/prisma';
import { Prisma } from '@prisma/client';

export const examRepository = {
  createAttempt: (
    data: {
      totalQuestions: number;
      randomizeQuestions: boolean;
      randomizeAnswers: boolean;
      questions: {
        questionId: string;
        position: number;
        questionSnapshot: Prisma.InputJsonValue;
        optionsSnapshot: Prisma.InputJsonValue;
        correctAnswersSnapshot: Prisma.InputJsonValue;
        explanationSnapshot: string;
      }[];
    },
    tx?: Prisma.TransactionClient
  ) => {
    const client = tx ?? prisma;
    return client.examAttempt.create({
=======
import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

export interface AttemptQuestionCreateData {
  questionId: string;
  position: number;
  questionSnapshot: unknown;
  optionsSnapshot: unknown;
  correctAnswersSnapshot: unknown;
  explanationSnapshot: string;
}

export const examRepository = {
  createAttempt(data: {
    totalQuestions: number;
    randomizeQuestions: boolean;
    randomizeAnswers: boolean;
    questions: AttemptQuestionCreateData[];
  }) {
    return prisma.examAttempt.create({
>>>>>>> origin/main
      data: {
        totalQuestions: data.totalQuestions,
        randomizeQuestions: data.randomizeQuestions,
        randomizeAnswers: data.randomizeAnswers,
<<<<<<< HEAD
        status: 'IN_PROGRESS',
        questions: { create: data.questions },
=======
        questions: {
          create: data.questions.map((question) => ({
            questionId: question.questionId,
            position: question.position,
            questionSnapshot: question.questionSnapshot as Prisma.InputJsonValue,
            optionsSnapshot: question.optionsSnapshot as Prisma.InputJsonValue,
            correctAnswersSnapshot: question.correctAnswersSnapshot as Prisma.InputJsonValue,
            explanationSnapshot: question.explanationSnapshot,
          })),
        },
>>>>>>> origin/main
      },
      include: { questions: { orderBy: { position: 'asc' } } },
    });
  },

<<<<<<< HEAD
  findById: (id: string) =>
    prisma.examAttempt.findUnique({
      where: { id },
      include: { questions: { orderBy: { position: 'asc' } } },
    }),

  findAll: () =>
    prisma.examAttempt.findMany({
      where: { status: 'COMPLETED' },
      orderBy: { completedAt: 'desc' },
    }),

  updateAnswer: (
    attemptQuestionId: string,
    selectedOptionLabels: string[]
  ) =>
    prisma.examAttemptQuestion.update({
      where: { id: attemptQuestionId },
      data: { selectedOptionLabels, answeredAt: new Date() },
    }),

  findAttemptQuestion: (attemptQuestionId: string) =>
    prisma.examAttemptQuestion.findUnique({ where: { id: attemptQuestionId } }),

  completeAttempt: (
=======
  findById(id: string) {
    return prisma.examAttempt.findUnique({
      where: { id },
      include: { questions: { orderBy: { position: 'asc' } } },
    });
  },

  findLatestInProgress() {
    return prisma.examAttempt.findFirst({
      where: { status: 'IN_PROGRESS' },
      orderBy: { startedAt: 'desc' },
      include: { questions: { orderBy: { position: 'asc' } } },
    });
  },

  listCompleted() {
    return prisma.examAttempt.findMany({
      where: { status: 'COMPLETED' },
      orderBy: { completedAt: 'desc' },
      select: {
        id: true,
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

  updateAnswer(attemptQuestionId: string, selectedOptionLabels: string[]) {
    return prisma.examAttemptQuestion.update({
      where: { id: attemptQuestionId },
      data: {
        selectedOptionLabels: selectedOptionLabels as Prisma.InputJsonValue,
        answeredAt: selectedOptionLabels.length > 0 ? new Date() : null,
      },
    });
  },

  completeAttempt(
>>>>>>> origin/main
    attemptId: string,
    result: {
      correctAnswers: number;
      missedAnswers: number;
      percentage: number;
      score: number;
      passed: boolean;
<<<<<<< HEAD
      questionUpdates: { id: string; isCorrect: boolean }[];
    },
    tx: Prisma.TransactionClient
  ) =>
    Promise.all([
      tx.examAttempt.update({
=======
      questionUpdates: Array<{ id: string; isCorrect: boolean }>;
    },
  ) {
    return prisma.$transaction(async (tx) => {
      const current = await tx.examAttempt.findUnique({ where: { id: attemptId } });
      if (!current) return null;
      if (current.status === 'COMPLETED') {
        return tx.examAttempt.findUnique({
          where: { id: attemptId },
          include: { questions: { orderBy: { position: 'asc' } } },
        });
      }

      await Promise.all(
        result.questionUpdates.map((item) =>
          tx.examAttemptQuestion.update({
            where: { id: item.id },
            data: { isCorrect: item.isCorrect },
          }),
        ),
      );

      return tx.examAttempt.update({
>>>>>>> origin/main
        where: { id: attemptId },
        data: {
          status: 'COMPLETED',
          completedAt: new Date(),
          correctAnswers: result.correctAnswers,
          missedAnswers: result.missedAnswers,
          percentage: result.percentage,
          score: result.score,
          passed: result.passed,
        },
<<<<<<< HEAD
      }),
      ...result.questionUpdates.map((u) =>
        tx.examAttemptQuestion.update({
          where: { id: u.id },
          data: { isCorrect: u.isCorrect },
        })
      ),
    ]),

  countCompleted: () => prisma.examAttempt.count({ where: { status: 'COMPLETED' } }),
};
=======
        include: { questions: { orderBy: { position: 'asc' } } },
      });
    });
  },
};
>>>>>>> origin/main
