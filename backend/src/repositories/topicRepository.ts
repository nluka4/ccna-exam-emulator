import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

export const topicRepository = {
  findAll() {
    return prisma.topic.findMany({
      orderBy: [{ order: 'asc' }, { dayNumber: 'asc' }],
      include: { _count: { select: { questions: true } } },
    });
  },

  findById(id: string) {
    return prisma.topic.findUnique({
      where: { id },
      include: { _count: { select: { questions: true } } },
    });
  },

  findByIds(ids: string[]) {
    return prisma.topic.findMany({ where: { id: { in: ids } } });
  },

  create(data: Prisma.TopicCreateInput) {
    return prisma.topic.create({ data });
  },
};
