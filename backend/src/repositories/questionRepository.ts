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
      orderBy: [{ topic: { order: 'asc' } }, { createdAt: 'asc' }],
    });
  },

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

  /** Practice exams only draw scorable choice questions whose answer key is known. */
  findByTopicIds(topicIds: string[]) {
    return prisma.question.findMany({
      where: {
        topicId: { in: topicIds },
        questionType: { in: ['SINGLE_CHOICE', 'MULTIPLE_CHOICE'] },
        answerKnown: true,
      },
      include: includeQuestion,
      orderBy: [{ topic: { order: 'asc' } }, { createdAt: 'asc' }],
    });
  },
};
