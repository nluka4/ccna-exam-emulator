import { parse } from 'csv-parse/sync';
import { importRepository } from '../repositories/importRepository';
import { AppError, ValidationError } from '../types/api';
import { AppQuestionType, CsvQuestionCandidate, CsvRowError } from '../types/domain';

const REQUIRED_HEADERS = [
  'external_id',
  'day_number',
  'topic',
  'question_type',
  'question',
  'option_a',
  'option_b',
  'option_c',
  'option_d',
  'option_e',
  'option_f',
  'correct_answers',
  'explanation',
] as const;

const OPTION_FIELDS = ['option_a', 'option_b', 'option_c', 'option_d', 'option_e', 'option_f'] as const;

type CsvRecord = Record<string, string | undefined>;

export interface CsvValidationResult {
  totalRows: number;
  candidates: CsvQuestionCandidate[];
  errors: CsvRowError[];
}

function clean(value: string | undefined): string {
  return (value ?? '').trim();
}

function parseQuestionType(value: string): AppQuestionType | null {
  const normalized = value.trim().toUpperCase();
  return normalized === 'SINGLE_CHOICE' || normalized === 'MULTIPLE_CHOICE' ? normalized : null;
}

export function parseAndValidateCsv(csvContent: string): CsvValidationResult {
  let records: CsvRecord[];
  try {
    records = parse(csvContent, {
      columns: (headers: string[]) => headers.map((header) => header.trim().toLowerCase()),
      bom: true,
      skip_empty_lines: true,
      trim: true,
      relax_quotes: false,
    }) as CsvRecord[];
  } catch (error) {
    throw new ValidationError('The CSV could not be parsed', {
      reason: error instanceof Error ? error.message : String(error),
    });
  }

  const firstRecord = records[0];
  if (!firstRecord && csvContent.trim().length === 0) {
    throw new ValidationError('The CSV file is empty');
  }

  const headerLine = csvContent.replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] ?? '';
  let headers: string[];
  try {
    headers = (parse(headerLine, { trim: true }) as string[][])[0]?.map((header) => header.toLowerCase()) ?? [];
  } catch {
    headers = [];
  }
  const missingHeaders = REQUIRED_HEADERS.filter((header) => !headers.includes(header));
  if (missingHeaders.length > 0) {
    throw new ValidationError('CSV headers do not match the required template', { missingHeaders });
  }
  if (records.length === 0) {
    throw new ValidationError('The CSV contains a header but no question rows');
  }

  const candidates: CsvQuestionCandidate[] = [];
  const errors: CsvRowError[] = [];
  const seenExternalIds = new Set<string>();

  records.forEach((record, recordIndex) => {
    const row = recordIndex + 2;
    const externalId = clean(record.external_id) || undefined;
    const dayText = clean(record.day_number);
    const dayNumber = Number(dayText);
    const topicName = clean(record.topic);
    const questionType = parseQuestionType(clean(record.question_type));
    const questionText = clean(record.question);
    const explanation = clean(record.explanation);
    const correctRaw = clean(record.correct_answers);
    const correctAnswers = [...new Set(correctRaw.split(';').map((value) => value.trim().toUpperCase()).filter(Boolean))];

    const options = OPTION_FIELDS.flatMap((field, optionIndex) => {
      const text = clean(record[field]);
      if (!text) return [];
      const label = String.fromCharCode(65 + optionIndex);
      return [{ label, text, order: optionIndex }];
    });

    const rowErrors: string[] = [];
    if (!Number.isInteger(dayNumber) || dayNumber <= 0) rowErrors.push('day_number must be a positive integer');
    if (!topicName) rowErrors.push('topic is required');
    if (!questionType) rowErrors.push('question_type must be SINGLE_CHOICE or MULTIPLE_CHOICE');
    if (!questionText) rowErrors.push('question is required');
    if (options.length < 2) rowErrors.push('at least two non-empty answer options are required');
    if (!explanation) rowErrors.push('explanation is required');
    if (correctAnswers.length === 0) rowErrors.push('correct_answers is required');

    const optionLabels = new Set(options.map((option) => option.label));
    const missingCorrect = correctAnswers.filter((answer) => !optionLabels.has(answer));
    if (missingCorrect.length > 0) {
      rowErrors.push(`correct_answers references missing option(s): ${missingCorrect.join(', ')}`);
    }
    if (questionType === 'SINGLE_CHOICE' && correctAnswers.length !== 1) {
      rowErrors.push('SINGLE_CHOICE must have exactly one correct answer');
    }
    if (questionType === 'MULTIPLE_CHOICE' && correctAnswers.length < 2) {
      rowErrors.push('MULTIPLE_CHOICE must have at least two correct answers');
    }
    if (externalId) {
      if (seenExternalIds.has(externalId)) rowErrors.push(`duplicate external_id in this CSV: ${externalId}`);
      seenExternalIds.add(externalId);
    }

    if (rowErrors.length > 0 || !questionType || !Number.isInteger(dayNumber) || dayNumber <= 0) {
      errors.push({ row, externalId, error: rowErrors.join('; ') });
      return;
    }

    candidates.push({
      row,
      externalId,
      dayNumber,
      topicName,
      questionType,
      questionText,
      explanation,
      options: options.map((option) => ({
        ...option,
        isCorrect: correctAnswers.includes(option.label),
      })),
    });
  });

  return { totalRows: records.length, candidates, errors };
}

export const importService = {
  parseAndValidate: parseAndValidateCsv,

  async importValidRows(fileName: string, validation: CsvValidationResult) {
    const externalIds = validation.candidates.flatMap((candidate) => candidate.externalId ? [candidate.externalId] : []);
    const existingIds = await importRepository.findExistingExternalIds(externalIds);

    const duplicateErrors: CsvRowError[] = [];
    const importable = validation.candidates.filter((candidate) => {
      if (candidate.externalId && existingIds.has(candidate.externalId)) {
        duplicateErrors.push({
          row: candidate.row,
          externalId: candidate.externalId,
          error: `external_id already exists in the database: ${candidate.externalId}`,
        });
        return false;
      }
      return true;
    });

    const errors = [...validation.errors, ...duplicateErrors].sort((a, b) => a.row - b.row);
    let importedCount = 0;
    let batchId: string | null = null;

    if (importable.length > 0 || validation.totalRows > 0) {
      try {
        const result = await importRepository.importCandidates({
          fileName,
          totalRows: validation.totalRows,
          invalidRows: errors.length,
          candidates: importable,
        });
        importedCount = result.importedCount;
        batchId = result.batch.id;
      } catch (error) {
        throw new AppError(
          'IMPORT_FAILED',
          'The validated questions could not be imported. No partial database changes were committed.',
          409,
          { reason: error instanceof Error ? error.message : String(error) },
        );
      }
    }

    return {
      batchId,
      totalRows: validation.totalRows,
      validRows: importedCount,
      invalidRows: errors.length,
      importedCount,
      validQuestions: importable.map((candidate) => ({
        row: candidate.row,
        externalId: candidate.externalId ?? null,
        dayNumber: candidate.dayNumber,
        topic: candidate.topicName,
        question: candidate.questionText,
      })),
      errors,
    };
  },
};
