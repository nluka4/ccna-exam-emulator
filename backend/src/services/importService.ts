import { parse } from 'csv-parse/sync';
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