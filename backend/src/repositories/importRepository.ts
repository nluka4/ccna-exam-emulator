import { ImportBatchStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { CsvQuestionCandidate } from '../types/domain';
import { domainForCourseDay } from '../utils/ccnaDomains';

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
            domain: domainForCourseDay(candidate.dayNumber),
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
