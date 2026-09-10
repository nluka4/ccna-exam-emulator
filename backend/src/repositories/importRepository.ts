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
      data: {
        totalQuestions: data.totalQuestions,
        randomizeQuestions: data.randomizeQuestions,
        randomizeAnswers: data.randomizeAnswers,
        status: 'IN_PROGRESS',
        questions: { create: data.questions },
      },
      include: { questions: { orderBy: { position: 'asc' } } },
    });
  },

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
    attemptId: string,
    result: {
      correctAnswers: number;
      missedAnswers: number;
      percentage: number;
      score: number;
      passed: boolean;
      questionUpdates: { id: string; isCorrect: boolean }[];
    },
    tx: Prisma.TransactionClient
  ) =>
    Promise.all([
      tx.examAttempt.update({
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