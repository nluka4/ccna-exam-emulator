import { CcnaDomain, Prisma, QuestionType } from '@prisma/client';
import { prisma } from '../config/prisma';

const includeQuestion = {
  topic: true,
  options: { orderBy: { order: Prisma.SortOrder.asc } },
} satisfies Prisma.QuestionInclude;

export type QuestionWithRelations = Prisma.QuestionGetPayload<{ include: typeof includeQuestion }>;

export interface QuestionListFilters {
  search?: string;
  topicId?: string;
  questionType?: QuestionType;
  dayMin?: number;
  dayMax?: number;
  /** A domain, or "UNASSIGNED" for questions without one. */
  domain?: CcnaDomain | 'UNASSIGNED';
  sourceExam?: string;
  /** IMPORTED = from converted exam archives, COURSE = Jeremy's IT Lab day questions. */
  origin?: 'IMPORTED' | 'COURSE';
  hasReviewFlags?: boolean;
}

const defaultOrder: Prisma.QuestionOrderByWithRelationInput[] = [
  { topic: { order: 'asc' } },
  { sourceExam: 'asc' },
  { sourceQuestionNumber: 'asc' },
  { createdAt: 'asc' },
];

export const questionRepository = {
  findAll(filters: QuestionListFilters = {}) {
    const and: Prisma.QuestionWhereInput[] = [];

    if (filters.topicId) and.push({ topicId: filters.topicId });
    if (filters.questionType) and.push({ questionType: filters.questionType });
    if (filters.domain) and.push({ domain: filters.domain === 'UNASSIGNED' ? null : filters.domain });
    if (filters.sourceExam) and.push({ sourceExam: filters.sourceExam });
    if (filters.origin === 'IMPORTED') and.push({ sourceExam: { not: null } });
    if (filters.origin === 'COURSE') and.push({ topicId: { not: null } });
    if (filters.hasReviewFlags === true) and.push({ NOT: { reviewFlags: { equals: Prisma.AnyNull } }, reviewResolvedAt: null });
    if (filters.hasReviewFlags === false) and.push({ OR: [{ reviewFlags: { equals: Prisma.AnyNull } }, { reviewResolvedAt: { not: null } }] });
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
        { codeBlock: { contains: search, mode: 'insensitive' } },
        { externalId: { contains: search, mode: 'insensitive' } },
        { sourceCategory: { contains: search, mode: 'insensitive' } },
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
      orderBy: defaultOrder,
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

  /** Every question with a domain; mock eligibility is evaluated in the service layer. */
  findWithDomain() {
    return prisma.question.findMany({
      where: { domain: { not: null } },
      include: includeQuestion,
      orderBy: { createdAt: 'asc' },
    });
  },

  findAllForSummary() {
    return prisma.question.findMany({ include: includeQuestion });
  },

  /** IDs of source questions that belong to an exam attempt that is still running. */
  async findIdsInActiveAttempts(questionIds?: string[]) {
    const rows = await prisma.examAttemptQuestion.findMany({
      where: {
        attempt: { status: 'IN_PROGRESS' },
        questionId: questionIds ? { in: questionIds } : { not: null },
      },
      select: { questionId: true },
      distinct: ['questionId'],
    });
    const ids = new Set(rows.flatMap((row) => (row.questionId ? [row.questionId] : [])));
    // While a mock with labs runs, every lab is treated alike, so the bank does not show which ones are still to come.
    if (await prisma.examAttempt.count({ where: { mode: 'MOCK', status: 'IN_PROGRESS', labCount: { gt: 0 } } })) {
      const labs = await prisma.question.findMany({ where: { questionType: 'LAB', ...(questionIds ? { id: { in: questionIds } } : {}) }, select: { id: true } });
      labs.forEach((lab) => ids.add(lab.id));
    }
    return ids;
  },

  update(id: string, data: Prisma.QuestionUpdateInput, options?: Array<{ label: string; text: string; isCorrect: boolean; order: number }>) {
    return prisma.$transaction(async (tx) => {
      if (options) {
        await tx.questionOption.deleteMany({ where: { questionId: id } });
        await tx.questionOption.createMany({ data: options.map((option) => ({ ...option, questionId: id })) });
      }
      return tx.question.update({ where: { id }, data, include: includeQuestion });
    });
  },
};
