import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ArchiveCandidate } from '../services/archive/convertedArchive';

export const archiveImportRepository = {
  async findExistingExternalIds(externalIds: string[]) {
    if (externalIds.length === 0) return new Set<string>();
    const rows = await prisma.question.findMany({
      where: { externalId: { in: externalIds } },
      select: { externalId: true },
    });
    return new Set(rows.flatMap((row) => (row.externalId ? [row.externalId] : [])));
  },

  createBatch(fileName: string, totalRows: number) {
    return prisma.importBatch.create({
      data: {
        fileName,
        totalRows,
        validRows: 0,
        invalidRows: 0,
        importedCount: 0,
        status: 'PARTIAL',
        sourceKind: 'CONVERTED_ARCHIVE',
      },
    });
  },

  finishBatch(id: string, data: { validRows: number; invalidRows: number; importedCount: number; storagePath: string | null; details: unknown }) {
    return prisma.importBatch.update({
      where: { id },
      data: {
        validRows: data.validRows,
        invalidRows: data.invalidRows,
        importedCount: data.importedCount,
        status: data.invalidRows > 0 ? 'PARTIAL' : 'COMPLETED',
        storagePath: data.storagePath,
        details: data.details as Prisma.InputJsonValue,
      },
    });
  },

  /**
   * Inserts one imported question with its options. Returns "duplicate" instead of
   * throwing when the source-qualified external ID already exists, so retrying the
   * same archive never overwrites edits made in the question bank.
   */
  async createQuestion(candidate: ArchiveCandidate, batchId: string): Promise<'created' | 'duplicate'> {
    try {
      await prisma.question.create({
        data: {
          externalId: candidate.externalId,
          topicId: null,
          questionText: candidate.questionText,
          questionType: candidate.questionType,
          explanation: candidate.explanation,
          domain: candidate.domain,
          sourceExam: candidate.exam,
          sourceQuestionNumber: candidate.questionNumber,
          sourceCategory: candidate.sourceCategory,
          sourcePages: candidate.sourcePages,
          codeBlock: candidate.codeBlock,
          referencesText: candidate.referencesText,
          rawOptions: candidate.rawOptions,
          rawCorrectAnswer: candidate.rawCorrectAnswer,
          answerKnown: candidate.answerKnown,
          dragDrop: candidate.dragDrop ? (candidate.dragDrop as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
          questionImagePath: candidate.questionImage?.assetPath ?? null,
          answerImagePath: candidate.answerImage?.assetPath ?? null,
          exhibitRequired: candidate.exhibitRequired,
          reviewFlags: candidate.reviewFlags.length > 0 ? (candidate.reviewFlags as unknown as Prisma.InputJsonValue) : Prisma.JsonNull,
          importBatchId: batchId,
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
      return 'created';
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return 'duplicate';
      throw error;
    }
  },
};
