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
      data: {
        totalQuestions: data.totalQuestions,
        randomizeQuestions: data.randomizeQuestions,
        randomizeAnswers: data.randomizeAnswers,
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
      },
      include: { questions: { orderBy: { position: 'asc' } } },
    });
  },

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
    attemptId: string,
    result: {
      correctAnswers: number;
      missedAnswers: number;
      percentage: number;
      score: number;
      passed: boolean;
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
        include: { questions: { orderBy: { position: 'asc' } } },
      });
    });
  },
};
