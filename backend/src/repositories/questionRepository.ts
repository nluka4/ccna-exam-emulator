<<<<<<< HEAD
import { prisma } from '../config/prisma';
import { Prisma } from '@prisma/client';

const withOptionsAndTopic = {
  options: { orderBy: { order: Prisma.SortOrder.asc } },
  topic: true,
} satisfies Prisma.QuestionInclude;

export const questionRepository = {
  findAll: (params: { search?: string; topicId?: string; questionType?: string } = {}) => {
    const where: Prisma.QuestionWhereInput = {};
    if (params.topicId) where.topicId = params.topicId;
    if (params.questionType) where.questionType = params.questionType as never;
    if (params.search) {
      where.OR = [
        { questionText: { contains: params.search, mode: 'insensitive' } },
        { topic: { name: { contains: params.search, mode: 'insensitive' } } },
      ];
    }
    return prisma.question.findMany({
      where,
      include: withOptionsAndTopic,
=======
import { Prisma, QuestionType } from '@prisma/client';
import { prisma } from '../config/prisma';

const includeQuestion = {
  topic: true,
  options: { orderBy: { order: Prisma.SortOrder.asc } },
} satisfies Prisma.QuestionInclude;

export interface QuestionListFilters {
  search?: string;
  topicId?: string;
  questionType?: QuestionType;
  dayMin?: number;
  dayMax?: number;
}

export const questionRepository = {
  findAll(filters: QuestionListFilters = {}) {
    const and: Prisma.QuestionWhereInput[] = [];

    if (filters.topicId) and.push({ topicId: filters.topicId });
    if (filters.questionType) and.push({ questionType: filters.questionType });
    if (filters.dayMin !== undefined || filters.dayMax !== undefined) {
      and.push({
        topic: {
          is: {
            dayNumber: {
              ...(filters.dayMin !== undefined ? { gte: filters.dayMin } : {}),
              ...(filters.dayMax !== undefined ? { lte: filters.dayMax } : {}),
            },
          },
        },
      });
    }
    if (filters.search?.trim()) {
      const search = filters.search.trim();
      const parsedDay = Number(search.replace(/^day\s*/i, ''));
      const ors: Prisma.QuestionWhereInput[] = [
        { questionText: { contains: search, mode: 'insensitive' } },
        { topic: { is: { name: { contains: search, mode: 'insensitive' } } } },
      ];
      if (Number.isInteger(parsedDay) && parsedDay > 0) {
        ors.push({ topic: { is: { dayNumber: parsedDay } } });
      }
      and.push({ OR: ors });
    }

    return prisma.question.findMany({
      where: and.length > 0 ? { AND: and } : undefined,
      include: includeQuestion,
>>>>>>> origin/main
      orderBy: [{ topic: { order: 'asc' } }, { createdAt: 'asc' }],
    });
  },

<<<<<<< HEAD
  findById: (id: string) =>
    prisma.question.findUnique({ where: { id }, include: withOptionsAndTopic }),

  findByTopicId: (topicId: string) =>
    prisma.question.findMany({
      where: { topicId },
      include: withOptionsAndTopic,
      orderBy: { createdAt: 'asc' },
    }),

  findRandomByTopicIds: async (topicIds: string[], limit: number) => {
    const all = await prisma.question.findMany({
      where: { topicId: { in: topicIds } },
      include: withOptionsAndTopic,
    });
    return { total: all.length, questions: shuffle(all).slice(0, limit) };
  },

  findByExternalId: (externalId: string) =>
    prisma.question.findUnique({ where: { externalId } }),

  countAll: () => prisma.question.count(),

  createWithOptions: (
    data: {
      topicId: string;
      externalId?: string | null;
      questionText: string;
      questionType: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE';
      explanation: string;
      options: { label: string; text: string; isCorrect: boolean; order: number }[];
    },
    tx: Prisma.TransactionClient
  ) =>
    tx.question.create({
      data: {
        topicId: data.topicId,
        externalId: data.externalId ?? undefined,
        questionText: data.questionText,
        questionType: data.questionType,
        explanation: data.explanation,
        options: { create: data.options },
      },
    }),
};

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
=======
  findById(id: string) {
    return prisma.question.findUnique({ where: { id }, include: includeQuestion });
  },

  findByTopicId(topicId: string) {
    return prisma.question.findMany({
      where: { topicId },
      include: includeQuestion,
      orderBy: { createdAt: 'asc' },
    });
  },

  findByTopicIds(topicIds: string[]) {
    return prisma.question.findMany({
      where: { topicId: { in: topicIds } },
      include: includeQuestion,
      orderBy: [{ topic: { order: 'asc' } }, { createdAt: 'asc' }],
    });
  },
};
>>>>>>> origin/main
