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
=======
import { ImportBatchStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { CsvQuestionCandidate } from '../types/domain';

function slugify(value: string): string {
  const normalized = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return normalized || 'topic';
}

export const importRepository = {
  async findExistingExternalIds(externalIds: string[]) {
    if (externalIds.length === 0) return new Set<string>();
    const rows = await prisma.question.findMany({
      where: { externalId: { in: externalIds } },
      select: { externalId: true },
    });
    return new Set(rows.flatMap((row) => (row.externalId ? [row.externalId] : [])));
  },

  async importCandidates(params: {
    fileName: string;
    totalRows: number;
    invalidRows: number;
    candidates: CsvQuestionCandidate[];
  }) {
    return prisma.$transaction(async (tx) => {
      let importedCount = 0;

      for (const candidate of params.candidates) {
        const topic = await tx.topic.upsert({
          where: { dayNumber: candidate.dayNumber },
          update: {},
          create: {
            dayNumber: candidate.dayNumber,
            name: candidate.topicName,
            slug: `day-${candidate.dayNumber}-${slugify(candidate.topicName)}`,
            order: candidate.dayNumber,
          },
        });

        await tx.question.create({
          data: {
            topicId: topic.id,
            externalId: candidate.externalId ?? null,
            questionText: candidate.questionText,
            questionType: candidate.questionType,
            explanation: candidate.explanation,
            options: {
              create: candidate.options.map((option) => ({
                label: option.label,
                text: option.text,
                isCorrect: option.isCorrect,
                order: option.order,
              })),
            },
          },
        });
        importedCount += 1;
      }

      const status: ImportBatchStatus = params.invalidRows > 0 ? 'PARTIAL' : 'COMPLETED';
      const batch = await tx.importBatch.create({
        data: {
          fileName: params.fileName,
          totalRows: params.totalRows,
          validRows: importedCount,
          invalidRows: params.invalidRows,
          importedCount,
          status,
        },
      });

      return { batch, importedCount };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  },
};
>>>>>>> origin/main
