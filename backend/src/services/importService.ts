import { parse } from 'csv-parse/sync';
<<<<<<< HEAD
import { topicRepository } from '../repositories/topicRepository';
import { questionRepository } from '../repositories/questionRepository';
import { importRepository } from '../repositories/importRepository';
import { AppError } from '../types/api';

export interface RawCsvRow {
  external_id?: string;
  day_number?: string;
  topic?: string;
  question_type?: string;
  question?: string;
  option_a?: string;
  option_b?: string;
  option_c?: string;
  option_d?: string;
  option_e?: string;
  option_f?: string;
  correct_answers?: string;
  explanation?: string;
}

export interface RowValidationResult {
  row: number;
  valid: boolean;
  error?: string;
  data?: {
    externalId: string | null;
    dayNumber: number;
    topicName: string;
    questionType: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE';
    questionText: string;
    explanation: string;
    options: { label: string; text: string; isCorrect: boolean; order: number }[];
  };
}

const OPTION_COLUMNS = ['option_a', 'option_b', 'option_c', 'option_d', 'option_e', 'option_f'] as const;
const LABELS = ['A', 'B', 'C', 'D', 'E', 'F'];

function validateRow(row: RawCsvRow, rowNumber: number): RowValidationResult {
  const dayNumberRaw = (row.day_number ?? '').trim();
  const dayNumber = Number(dayNumberRaw);
  if (!dayNumberRaw || Number.isNaN(dayNumber) || dayNumber <= 0) {
    return { row: rowNumber, valid: false, error: `Invalid day_number: "${row.day_number}"` };
  }

  const topicName = (row.topic ?? '').trim();
  if (!topicName) {
    return { row: rowNumber, valid: false, error: 'Missing topic name' };
  }

  const questionType = (row.question_type ?? '').trim().toUpperCase();
  if (questionType !== 'SINGLE_CHOICE' && questionType !== 'MULTIPLE_CHOICE') {
    return {
      row: rowNumber,
      valid: false,
      error: `Unsupported question_type: "${row.question_type}". Must be SINGLE_CHOICE or MULTIPLE_CHOICE.`,
    };
  }

  const questionText = (row.question ?? '').trim();
  if (!questionText) {
    return { row: rowNumber, valid: false, error: 'Missing question text' };
  }

  const explanation = (row.explanation ?? '').trim();
  if (!explanation) {
    return { row: rowNumber, valid: false, error: 'Missing explanation' };
  }

  const options: { label: string; text: string; isCorrect: boolean; order: number }[] = [];
  OPTION_COLUMNS.forEach((col, idx) => {
    const text = (row[col] ?? '').trim();
    if (text) {
      options.push({ label: LABELS[idx], text, isCorrect: false, order: idx });
    }
  });

  if (options.length < 2) {
    return { row: rowNumber, valid: false, error: `At least two answer options are required, found ${options.length}` };
  }

  const correctRaw = (row.correct_answers ?? '').trim();
  if (!correctRaw) {
    return { row: rowNumber, valid: false, error: 'Missing correct_answers' };
  }
  const correctLabels = correctRaw
    .split(';')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);

  const validLabels = new Set(options.map((o) => o.label));
  for (const label of correctLabels) {
    if (!validLabels.has(label)) {
      return {
        row: rowNumber,
        valid: false,
        error: `correct_answers references option "${label}" which does not exist among provided options`,
      };
    }
  }

  if (questionType === 'SINGLE_CHOICE' && correctLabels.length !== 1) {
    return {
      row: rowNumber,
      valid: false,
      error: `SINGLE_CHOICE requires exactly one correct answer, found ${correctLabels.length}`,
    };
  }
  if (questionType === 'MULTIPLE_CHOICE' && correctLabels.length < 2) {
    return {
      row: rowNumber,
      valid: false,
      error: `MULTIPLE_CHOICE requires at least two correct answers, found ${correctLabels.length}`,
    };
  }

  const correctSet = new Set(correctLabels);
  const finalOptions = options.map((o) => ({ ...o, isCorrect: correctSet.has(o.label) }));

  const externalId = (row.external_id ?? '').trim() || null;

  return {
    row: rowNumber,
    valid: true,
    data: {
      externalId,
      dayNumber,
      topicName,
      questionType: questionType as 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE',
      questionText,
      explanation,
      options: finalOptions,
    },
  };
}

export const importService = {
  /** Parses + validates every row. Never throws on a bad row — collects errors instead. */
  parseAndValidate(csvContent: string): RowValidationResult[] {
    let records: RawCsvRow[];
    try {
      records = parse(csvContent, {
        columns: true,
        skip_empty_lines: true,
        trim: false, // we trim per-field so embedded newlines/commas in quoted fields survive
        relax_column_count: true,
      });
    } catch (err) {
      throw new AppError('CSV_PARSE_ERROR', `Could not parse CSV file: ${(err as Error).message}`, 400);
    }

    if (records.length === 0) {
      throw new AppError('CSV_EMPTY', 'The CSV file contains no data rows', 400);
    }

    return records.map((row, idx) => validateRow(row, idx + 2)); // +2: header is row 1
  },

  async importValidRows(fileName: string, results: RowValidationResult[]) {
    const validResults = results.filter((r) => r.valid && r.data);
    const invalidResults = results.filter((r) => !r.valid);

    const seenExternalIds = new Set<string>();
    const importErrors: { row: number; error: string }[] = invalidResults.map((r) => ({
      row: r.row,
      error: r.error ?? 'Unknown validation error',
    }));

    let importedCount = 0;

    await importRepository.runInTransaction(async (tx) => {
      for (const result of validResults) {
        const data = result.data!;
        try {
          // Duplicate external_id within the same file: skip safely
          if (data.externalId) {
            if (seenExternalIds.has(data.externalId)) {
              importErrors.push({ row: result.row, error: `Duplicate external_id "${data.externalId}" within file, skipped` });
              continue;
            }
            const existing = await questionRepository.findByExternalId(data.externalId);
            if (existing) {
              importErrors.push({ row: result.row, error: `external_id "${data.externalId}" already exists in database, skipped` });
              continue;
            }
            seenExternalIds.add(data.externalId);
          }

          const topic = await topicRepository.upsertByDayAndName(data.dayNumber, data.topicName, tx);

          await questionRepository.createWithOptions(
            {
              topicId: topic.id,
              externalId: data.externalId,
              questionText: data.questionText,
              questionType: data.questionType,
              explanation: data.explanation,
              options: data.options,
            },
            tx
          );
          importedCount++;
        } catch (err) {
          importErrors.push({ row: result.row, error: `Import failed: ${(err as Error).message}` });
        }
      }
    });

    const status = importErrors.length === 0 ? 'COMPLETED' : importedCount > 0 ? 'COMPLETED_WITH_ERRORS' : 'FAILED';

    const batch = await importRepository.createBatchRecord({
      fileName,
      totalRows: results.length,
      validRows: validResults.length,
      invalidRows: invalidResults.length,
      importedCount,
      status,
      errorsSummary: importErrors,
    });

    return {
      batchId: batch.id,
      totalRows: results.length,
      validRows: validResults.length,
      invalidRows: invalidResults.length,
      importedCount,
      status,
      errors: importErrors,
    };
  },
};
=======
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
>>>>>>> origin/main
