<<<<<<< HEAD
import { prisma } from '../config/prisma';
import { Prisma } from '@prisma/client';

export const topicRepository = {
  findAll: () =>
    prisma.topic.findMany({
      orderBy: [{ order: 'asc' }, { dayNumber: 'asc' }],
      include: { _count: { select: { questions: true } } },
    }),

  findById: (id: string) =>
    prisma.topic.findUnique({
      where: { id },
      include: { _count: { select: { questions: true } } },
    }),

  findBySlug: (slug: string) => prisma.topic.findUnique({ where: { slug } }),

  findByIds: (ids: string[]) => prisma.topic.findMany({ where: { id: { in: ids } } }),

  /** Find or create a topic by day number (used during CSV import). */
  upsertByDayAndName: (dayNumber: number, name: string, tx?: Prisma.TransactionClient) => {
    const client = tx ?? prisma;
    const slug = `day-${dayNumber}-${slugify(name)}`;
    return client.topic.upsert({
      where: { slug },
      update: {},
      create: { dayNumber, name, slug, order: dayNumber },
    });
  },

  create: (data: Prisma.TopicCreateInput) => prisma.topic.create({ data }),

  count: () => prisma.topic.count(),
};

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}
=======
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
>>>>>>> origin/main
