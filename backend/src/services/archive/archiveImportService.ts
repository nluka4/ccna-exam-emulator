import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { dataPaths, ensureDataDirs, resolveAssetPath } from '../../config/dataPaths';
import { logger } from '../../config/logger';
import { archiveImportRepository } from '../../repositories/archiveImportRepository';
import { AppError, NotFoundError, ValidationError } from '../../types/api';
import { assignTopicsToImportedQuestions } from '../topics/topicAssignment';
import { ArchiveCandidate, ArchiveRowError, parseConvertedArchive, ParsedArchive } from './convertedArchive';
import { extractZipSafely, UnsafeArchiveError } from './zipExtractor';

const STAGING_TTL_MS = 24 * 60 * 60 * 1000;
const TOKEN_PATTERN = /^[0-9a-f-]{36}$/;
const committing = new Set<string>();

interface StagedManifest {
  token: string;
  fileName: string;
  createdAt: string;
  parsed: ParsedArchive;
}

export type PreviewRowStatus = 'NEW' | 'DUPLICATE' | 'ERROR';

function stagingDir(token: string) {
  if (!TOKEN_PATTERN.test(token)) throw new NotFoundError('Unknown import preview');
  return path.join(dataPaths.staging(), token);
}

function removeDir(dir: string) {
  fs.rmSync(dir, { recursive: true, force: true });
}

function cleanupStaleStaging() {
  try {
    for (const name of fs.readdirSync(dataPaths.staging())) {
      const dir = path.join(dataPaths.staging(), name);
      const age = Date.now() - fs.statSync(dir).mtimeMs;
      if (age > STAGING_TTL_MS && !committing.has(name)) removeDir(dir);
    }
  } catch (error) {
    logger.warn('Could not clean stale import staging folders', { error: error instanceof Error ? error.message : String(error) });
  }
}

function readManifest(token: string): StagedManifest {
  const file = path.join(stagingDir(token), 'manifest.json');
  if (!fs.existsSync(file)) throw new NotFoundError('This import preview has expired or was already imported. Upload the archive again.');
  return JSON.parse(fs.readFileSync(file, 'utf-8')) as StagedManifest;
}

function countBy<T>(values: T[], key: (value: T) => string) {
  return values.reduce<Record<string, number>>((acc, value) => {
    const name = key(value);
    acc[name] = (acc[name] ?? 0) + 1;
    return acc;
  }, {});
}

function buildPreview(manifest: StagedManifest, existing: Set<string>) {
  const { parsed } = manifest;
  const rows = [
    ...parsed.candidates.map((candidate) => ({
      externalId: candidate.externalId,
      exam: candidate.exam,
      questionNumber: candidate.questionNumber,
      sourceFile: candidate.sourceFile,
      row: candidate.row,
      questionType: candidate.questionType,
      domain: candidate.domain,
      sourceCategory: candidate.sourceCategory,
      status: (existing.has(candidate.externalId) ? 'DUPLICATE' : 'NEW') as PreviewRowStatus,
      questionPreview: candidate.questionText.slice(0, 160),
      hasQuestionImage: Boolean(candidate.questionImage),
      hasAnswerImage: Boolean(candidate.answerImage),
      warnings: candidate.warnings,
      errors: [] as string[],
      mockEligible: candidate.ineligibleReasons.length === 0,
      ineligibleReasons: candidate.ineligibleReasons,
    })),
    ...parsed.rowErrors.map((error: ArchiveRowError) => ({
      externalId: error.externalId,
      exam: error.exam,
      questionNumber: error.questionNumber,
      sourceFile: error.sourceFile,
      row: error.row,
      questionType: null,
      domain: null,
      sourceCategory: null,
      status: 'ERROR' as PreviewRowStatus,
      questionPreview: '',
      hasQuestionImage: false,
      hasAnswerImage: false,
      warnings: [] as string[],
      errors: error.errors,
      mockEligible: false,
      ineligibleReasons: [],
    })),
  ].sort((a, b) => (a.sourceFile ?? '').localeCompare(b.sourceFile ?? '') || a.row - b.row);

  const exams = new Map<string, { exam: string; rows: number; byType: Record<string, number>; newRows: number; duplicates: number; errors: number; mockEligible: number; questionImages: number; answerImages: number }>();
  for (const row of rows) {
    const name = row.exam ?? '(unknown exam)';
    const entry = exams.get(name) ?? { exam: name, rows: 0, byType: {}, newRows: 0, duplicates: 0, errors: 0, mockEligible: 0, questionImages: 0, answerImages: 0 };
    entry.rows += 1;
    if (row.questionType) entry.byType[row.questionType] = (entry.byType[row.questionType] ?? 0) + 1;
    if (row.status === 'NEW') entry.newRows += 1;
    if (row.status === 'DUPLICATE') entry.duplicates += 1;
    if (row.status === 'ERROR') entry.errors += 1;
    if (row.mockEligible) entry.mockEligible += 1;
    if (row.hasQuestionImage) entry.questionImages += 1;
    if (row.hasAnswerImage) entry.answerImages += 1;
    exams.set(name, entry);
  }

  return {
    token: manifest.token,
    fileName: manifest.fileName,
    createdAt: manifest.createdAt,
    totals: {
      rows: rows.length,
      newRows: rows.filter((row) => row.status === 'NEW').length,
      duplicates: rows.filter((row) => row.status === 'DUPLICATE').length,
      errors: rows.filter((row) => row.status === 'ERROR').length,
      withWarnings: rows.filter((row) => row.warnings.length > 0).length,
      mockEligible: rows.filter((row) => row.mockEligible).length,
      questionImages: rows.filter((row) => row.hasQuestionImage).length,
      answerImages: rows.filter((row) => row.hasAnswerImage).length,
      byType: countBy(parsed.candidates, (candidate) => candidate.questionType),
      ineligibleByReason: countBy(parsed.candidates.flatMap((candidate) => candidate.ineligibleReasons), (reason) => reason.code),
    },
    exams: [...exams.values()].sort((a, b) => a.exam.localeCompare(b.exam)),
    archiveWarnings: parsed.archiveWarnings,
    sideFiles: { reviewCsv: parsed.layout.reviewCsv, pageMapCsv: parsed.layout.pageMapCsv },
    rows,
  };
}

/** Moves (or copies) one staged image into the asset store unless it already exists. */
function storeAsset(filesDir: string, archivePath: string, assetPath: string): 'stored' | 'kept' {
  const target = resolveAssetPath(assetPath);
  if (!target) throw new AppError('INVALID_ASSET_PATH', `Refusing to write asset outside the data directory: ${assetPath}`, 500);
  if (fs.existsSync(target)) return 'kept';
  const source = path.join(filesDir, ...archivePath.split('/'));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  try {
    fs.renameSync(source, target);
  } catch {
    fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
  }
  return 'stored';
}

export const archiveImportService = {
  /** Extracts and validates an uploaded archive without touching the database. */
  async preview(uploadPath: string, originalName: string) {
    ensureDataDirs();
    cleanupStaleStaging();
    const token = randomUUID();
    const dir = stagingDir(token);
    const filesDir = path.join(dir, 'files');
    try {
      const extraction = await extractZipSafely(uploadPath, filesDir);
      const parsed = parseConvertedArchive(extraction.files, (relative) => fs.readFileSync(path.join(filesDir, ...relative.split('/')), 'utf-8'));
      if (extraction.skipped.length > 0) {
        parsed.archiveWarnings.push(`${extraction.skipped.length} file(s) were skipped: ${extraction.skipped.slice(0, 5).map((item) => `${item.path} (${item.reason})`).join(', ')}${extraction.skipped.length > 5 ? ', …' : ''}`);
      }
      if (parsed.layout.csvFiles.length === 0) {
        throw new ValidationError('The archive does not contain any exam CSV files (expected Exam_X/exam_X.csv with an images/ folder).');
      }
      const manifest: StagedManifest = { token, fileName: originalName, createdAt: new Date().toISOString(), parsed };
      fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest));
      const existing = await archiveImportRepository.findExistingExternalIds(parsed.candidates.map((candidate) => candidate.externalId));
      return buildPreview(manifest, existing);
    } catch (error) {
      removeDir(dir);
      if (error instanceof UnsafeArchiveError) throw new ValidationError(error.message);
      throw error;
    } finally {
      fs.rmSync(uploadPath, { force: true });
    }
  },

  async getPreview(token: string) {
    const manifest = readManifest(token);
    const existing = await archiveImportRepository.findExistingExternalIds(manifest.parsed.candidates.map((candidate) => candidate.externalId));
    return buildPreview(manifest, existing);
  },

  discard(token: string) {
    if (committing.has(token)) throw new AppError('IMPORT_IN_PROGRESS', 'This archive is being imported right now', 409);
    removeDir(stagingDir(token));
    return { discarded: true };
  },

  /**
   * Imports a previewed archive. Each row is inserted independently: existing IDs are
   * skipped (never overwritten), failures are reported per row, and the staging folder
   * is only removed after every row was handled, so a failed run can simply be retried.
   */
  async commit(token: string) {
    const dir = stagingDir(token);
    if (committing.has(token)) throw new AppError('IMPORT_IN_PROGRESS', 'This archive is already being imported', 409);
    const manifest = readManifest(token);
    committing.add(token);
    try {
      ensureDataDirs();
      const filesDir = path.join(dir, 'files');
      const { parsed } = manifest;
      const batch = await archiveImportRepository.createBatch(manifest.fileName, parsed.totalRows);
      const existing = await archiveImportRepository.findExistingExternalIds(parsed.candidates.map((candidate) => candidate.externalId));

      const imported: string[] = [];
      const duplicates: string[] = [];
      const failed: Array<{ externalId: string | null; sourceFile: string; row: number; reason: string }> = parsed.rowErrors.map((error) => ({
        externalId: error.externalId,
        sourceFile: error.sourceFile,
        row: error.row,
        reason: error.errors.join('; '),
      }));
      let assetsStored = 0;
      let assetsKept = 0;

      for (const candidate of parsed.candidates as ArchiveCandidate[]) {
        if (existing.has(candidate.externalId)) {
          duplicates.push(candidate.externalId);
          continue;
        }
        try {
          for (const image of [candidate.questionImage, candidate.answerImage]) {
            if (!image) continue;
            const outcome = storeAsset(filesDir, image.archivePath, image.assetPath);
            if (outcome === 'stored') assetsStored += 1;
            else assetsKept += 1;
          }
          const outcome = await archiveImportRepository.createQuestion(candidate, batch.id);
          if (outcome === 'created') imported.push(candidate.externalId);
          else duplicates.push(candidate.externalId);
        } catch (error) {
          failed.push({
            externalId: candidate.externalId,
            sourceFile: candidate.sourceFile,
            row: candidate.row,
            reason: error instanceof Error ? error.message : String(error),
          });
        }
      }

      // Sort the new questions into course days (and fill missing domains from them).
      const topics = await assignTopicsToImportedQuestions({ importBatchId: batch.id });

      // Keep the source CSVs (not the images, which now live in assets/) with the batch.
      const archiveDir = path.join(dataPaths.imports(), batch.id);
      const sourceCsvs = [
        ...parsed.layout.csvFiles.map((file) => file.csvPath),
        ...(parsed.layout.reviewCsv ? [parsed.layout.reviewCsv] : []),
        ...(parsed.layout.pageMapCsv ? [parsed.layout.pageMapCsv] : []),
      ];
      for (const csv of sourceCsvs) {
        const target = path.join(archiveDir, ...csv.split('/'));
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(path.join(filesDir, ...csv.split('/')), target);
      }

      const summary = {
        batchId: batch.id,
        fileName: manifest.fileName,
        totalRows: parsed.totalRows,
        importedCount: imported.length,
        skippedDuplicates: duplicates.length,
        failedCount: failed.length,
        assetsStored,
        assetsKept,
        topicsAssigned: topics.assigned,
        imported,
        duplicates,
        failed,
      };
      await archiveImportRepository.finishBatch(batch.id, {
        validRows: imported.length + duplicates.length,
        invalidRows: failed.length,
        importedCount: imported.length,
        storagePath: path.relative(dataPaths.root(), archiveDir).split(path.sep).join('/'),
        details: { skippedDuplicates: duplicates.length, failed, assetsStored, assetsKept },
      });

      if (failed.every((item) => parsed.rowErrors.some((error) => error.sourceFile === item.sourceFile && error.row === item.row))) {
        removeDir(dir);
      }
      return summary;
    } finally {
      committing.delete(token);
    }
  },
};
