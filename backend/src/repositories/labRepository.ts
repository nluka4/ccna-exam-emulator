import { CcnaDomain, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';

const json = (value: unknown) => value as Prisma.InputJsonValue;

export const labRepository = {
  findDefinitions() {
    return prisma.labDefinition.findMany({ orderBy: { externalId: 'asc' }, include: { question: { select: { id: true, sourceExam: true, sourceQuestionNumber: true, topic: { select: { dayNumber: true, name: true } } } } } });
  },
  findReady() {
    return prisma.labDefinition.findMany({ where: { verifiedAt: { not: null }, unavailableReason: null, questionId: { not: null } }, include: { question: { include: { topic: true, options: true } } } });
  },
  findDefinition(externalId: string) {
    return prisma.labDefinition.findUnique({ where: { externalId } });
  },
  findLabQuestions() {
    return prisma.question.findMany({ where: { questionType: 'LAB' }, orderBy: { externalId: 'asc' }, select: { id: true, externalId: true, sourceExam: true, sourceQuestionNumber: true, domain: true, questionText: true, topic: { select: { dayNumber: true, name: true } } } });
  },
  upsertDefinition(externalId: string, data: { questionId: string | null; version: number; title: string; domain: CcnaDomain; tags: string[]; content: unknown; contentHash: string; verifiedAt: Date | null; unavailableReason: string | null }) {
    const values = { ...data, content: json(data.content) };
    return prisma.labDefinition.upsert({ where: { externalId }, create: { externalId, ...values }, update: values });
  },
  liveMockWithLabs(now: Date) {
    return prisma.examAttempt.findFirst({ where: { mode: 'MOCK', status: 'IN_PROGRESS', labCount: { gt: 0 }, deadlineAt: { gt: now } }, select: { id: true } });
  },
  sessionSummaries() {
    return prisma.labSession.findMany({ where: { mode: 'PRACTICE' }, orderBy: { startedAt: 'asc' }, select: { id: true, externalId: true, status: true, fraction: true, startedAt: true, completedAt: true, changed: true } });
  },
  findSession(id: string) {
    return prisma.labSession.findUnique({ where: { id }, include: { commands: { orderBy: { sequence: 'asc' } }, attemptQuestion: { select: { position: true, attemptId: true, lockedAt: true, attempt: { select: { status: true, currentPosition: true, deadlineAt: true, totalQuestions: true } } } } } });
  },
};
export type StoredLabSession = NonNullable<Prisma.PromiseReturnType<typeof labRepository.findSession>>;
