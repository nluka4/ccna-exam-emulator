import path from 'path';
import { parse } from 'csv-parse/sync';
import { CcnaDomainKey, domainForCourseDay, domainFromCategory } from '../../utils/ccnaDomains';
import { suggestTopicDay } from '../topics/topicClassifier';
import {
  decodeLiteralLineBreaks,
  detectsExhibit,
  DragDropSpec,
  parseChoiceAnswer,
  parseChoiceOptions,
  parseDragDrop,
  repairOcrDigits,
} from '../convertedExam/questionParsing';
import { IneligibilityReason, mockIneligibility, ReviewFlag } from '../questionEligibility';

export const CONVERTED_CSV_COLUMNS = [
  'exam', 'q_no', 'type', 'category', 'question', 'code_block', 'options',
  'correct_answer', 'explanation', 'reference', 'question_image', 'answer_image',
] as const;

const TYPE_MAP: Record<string, ImportedQuestionType> = {
  single_choice: 'SINGLE_CHOICE',
  multiple_choice: 'MULTIPLE_CHOICE',
  drag_and_drop: 'DRAG_AND_DROP',
  lab: 'LAB',
  other: 'OTHER',
};

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp']);

export type ImportedQuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'DRAG_AND_DROP' | 'LAB' | 'OTHER';

export interface ArchiveImageRef {
  /** Path of the image inside the extracted archive (forward slashes). */
  archivePath: string;
  /** Source-qualified asset path stored on the question, e.g. "exam-a/q01_question.png". */
  assetPath: string;
}

export interface ArchiveCandidate {
  externalId: string;
  sourceFile: string;
  row: number;
  exam: string;
  questionNumber: number;
  questionType: ImportedQuestionType;
  questionText: string;
  codeBlock: string | null;
  explanation: string;
  referencesText: string | null;
  sourceCategory: string | null;
  domain: CcnaDomainKey | null;
  /** Course day suggested by the topic classifier (the commit stores it as the topic). */
  suggestedTopicDay: number | null;
  rawOptions: string;
  rawCorrectAnswer: string;
  answerKnown: boolean;
  options: Array<{ label: string; text: string; isCorrect: boolean; order: number }>;
  dragDrop: DragDropSpec | null;
  questionImage: ArchiveImageRef | null;
  answerImage: ArchiveImageRef | null;
  exhibitRequired: boolean;
  reviewFlags: ReviewFlag[];
  sourcePages: string | null;
  warnings: string[];
  ineligibleReasons: IneligibilityReason[];
}

export interface ArchiveRowError {
  sourceFile: string;
  row: number;
  externalId: string | null;
  exam: string | null;
  questionNumber: number | null;
  errors: string[];
}

export interface ArchiveLayout {
  csvFiles: Array<{ csvPath: string; imagesDir: string }>;
  reviewCsv: string | null;
  pageMapCsv: string | null;
}

export interface ParsedArchive {
  layout: ArchiveLayout;
  candidates: ArchiveCandidate[];
  rowErrors: ArchiveRowError[];
  archiveWarnings: string[];
  totalRows: number;
}

export function slugifyExam(exam: string): string {
  return exam.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'exam';
}

export function buildExternalId(exam: string, questionNumber: number): string {
  return `${slugifyExam(exam)}-q${String(questionNumber).padStart(2, '0')}`;
}

function shallowest(paths: string[]): string | null {
  return [...paths].sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b))[0] ?? null;
}

export function locateArchiveLayout(files: string[]): ArchiveLayout {
  const csvs = files.filter((file) => file.toLowerCase().endsWith('.csv'));
  const byBase = (name: string) => csvs.filter((file) => path.posix.basename(file).toLowerCase() === name);
  const reviewCsv = shallowest(byBase('review.csv'));
  const pageMapCsv = shallowest(byBase('page_map.csv'));
  const csvFiles = csvs
    .filter((file) => !['review.csv', 'page_map.csv'].includes(path.posix.basename(file).toLowerCase()))
    .sort((a, b) => a.localeCompare(b))
    .map((csvPath) => {
      const dir = path.posix.dirname(csvPath);
      return { csvPath, imagesDir: dir === '.' ? 'images' : `${dir}/images` };
    });
  return { csvFiles, reviewCsv, pageMapCsv };
}

function parseCsv(content: string): Record<string, string>[] {
  return parse(content, {
    columns: (headers: string[]) => headers.map((header) => header.trim().toLowerCase()),
    bom: true,
    skip_empty_lines: true,
    relax_column_count: false,
    trim: false,
  }) as Record<string, string>[];
}

function headerOf(content: string): string[] {
  const records = parse(content, { bom: true, to_line: 1, relax_column_count: true }) as string[][];
  return (records[0] ?? []).map((header) => header.trim().toLowerCase());
}

function keyOf(exam: string, questionNumber: number) {
  return `${slugifyExam(exam)}#${questionNumber}`;
}

export function parseSideTables(reviewContent: string | null, pageMapContent: string | null) {
  const review = new Map<string, ReviewFlag[]>();
  const pages = new Map<string, { pages: string; note: string }>();
  const warnings: string[] = [];
  if (reviewContent) {
    try {
      for (const record of parseCsv(reviewContent)) {
        const qNo = Number(record.q_no);
        const issue = (record.issue ?? '').trim();
        if (!record.exam || !Number.isInteger(qNo) || !issue) continue;
        const key = keyOf(record.exam, qNo);
        const list = review.get(key) ?? [];
        if (!list.some((flag) => flag.issue === issue)) list.push({ issue, source: 'review.csv' });
        review.set(key, list);
      }
    } catch (error) {
      warnings.push(`review.csv could not be parsed and was ignored: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (pageMapContent) {
    try {
      for (const record of parseCsv(pageMapContent)) {
        const qNo = Number(record.q_no);
        if (!record.exam || !Number.isInteger(qNo)) continue;
        const start = (record.start_page ?? '').trim();
        const end = (record.end_page ?? '').trim();
        pages.set(keyOf(record.exam, qNo), {
          pages: start && end && start !== end ? `${start}-${end}` : start || end,
          note: (record.note ?? '').trim(),
        });
      }
    } catch (error) {
      warnings.push(`page_map.csv could not be parsed and was ignored: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { review, pages, warnings };
}

function examFromFolder(csvPath: string): string {
  const folder = path.posix.basename(path.posix.dirname(csvPath));
  return folder && folder !== '.' ? folder.replace(/_/g, ' ') : path.posix.basename(csvPath, '.csv');
}

/**
 * Parses every exam CSV in an extracted archive and validates rows, identities and
 * image references. Pure apart from the injected file reader, so it can be unit tested.
 */
export function parseConvertedArchive(files: string[], readText: (relativePath: string) => string): ParsedArchive {
  const layout = locateArchiveLayout(files);
  const fileSet = new Set(files);
  const lowerFiles = new Map(files.map((file) => [file.toLowerCase(), file]));
  const archiveWarnings: string[] = [];
  const candidates: ArchiveCandidate[] = [];
  const rowErrors: ArchiveRowError[] = [];
  const seenIds = new Map<string, string>();
  let totalRows = 0;

  if (layout.csvFiles.length === 0) archiveWarnings.push('No exam CSV files were found in the archive.');
  if (!layout.reviewCsv) archiveWarnings.push('review.csv is not present; no OCR review flags were attached.');
  if (!layout.pageMapCsv) archiveWarnings.push('page_map.csv is not present; source page ranges are unavailable.');

  const side = parseSideTables(
    layout.reviewCsv ? readText(layout.reviewCsv) : null,
    layout.pageMapCsv ? readText(layout.pageMapCsv) : null,
  );
  archiveWarnings.push(...side.warnings);

  const resolveImage = (imagesDir: string, exam: string, fileName: string): { ref: ArchiveImageRef | null; error: string | null } => {
    const name = fileName.trim();
    if (!name) return { ref: null, error: null };
    if (name.includes('/') || name.includes('\\') || name.includes('..') || name.includes('\0')) {
      return { ref: null, error: `image reference "${name}" must be a plain file name` };
    }
    if (!IMAGE_EXTENSIONS.has(path.posix.extname(name).toLowerCase())) {
      return { ref: null, error: `image reference "${name}" is not a supported image type` };
    }
    const wanted = `${imagesDir}/${name}`;
    const actual = fileSet.has(wanted) ? wanted : lowerFiles.get(wanted.toLowerCase());
    if (!actual) return { ref: null, error: `image "${name}" was not found in ${imagesDir}/` };
    return { ref: { archivePath: actual, assetPath: `${slugifyExam(exam)}/${path.posix.basename(actual)}` }, error: null };
  };

  for (const { csvPath, imagesDir } of layout.csvFiles) {
    const content = readText(csvPath);
    let header: string[];
    let records: Record<string, string>[];
    try {
      header = headerOf(content);
      records = parseCsv(content);
    } catch (error) {
      rowErrors.push({ sourceFile: csvPath, row: 0, externalId: null, exam: null, questionNumber: null, errors: [`CSV could not be parsed: ${error instanceof Error ? error.message : String(error)}`] });
      continue;
    }
    const missing = CONVERTED_CSV_COLUMNS.filter((column) => !header.includes(column));
    if (missing.length > 0) {
      rowErrors.push({ sourceFile: csvPath, row: 1, externalId: null, exam: null, questionNumber: null, errors: [`missing required column(s): ${missing.join(', ')}`] });
      continue;
    }
    const extra = header.filter((column) => !(CONVERTED_CSV_COLUMNS as readonly string[]).includes(column));
    if (extra.length > 0) archiveWarnings.push(`${csvPath}: ignored extra column(s) ${extra.join(', ')}`);

    records.forEach((record, index) => {
      totalRows += 1;
      const row = index + 2;
      const errors: string[] = [];
      const warnings: string[] = [];
      const exam = (record.exam ?? '').trim() || examFromFolder(csvPath);
      const qNoText = (record.q_no ?? '').trim();
      const questionNumber = /^\d+$/.test(qNoText) ? Number(qNoText) : NaN;
      if (!Number.isInteger(questionNumber) || questionNumber <= 0) errors.push(`q_no "${qNoText}" is not a positive integer`);
      const externalId = Number.isInteger(questionNumber) && questionNumber > 0 ? buildExternalId(exam, questionNumber) : null;
      if (externalId) {
        const previous = seenIds.get(externalId);
        if (previous) errors.push(`duplicate question identity ${externalId} (also in ${previous})`);
        else seenIds.set(externalId, `${csvPath} row ${row}`);
      }

      const typeText = (record.type ?? '').trim().toLowerCase();
      const questionType = TYPE_MAP[typeText];
      if (!questionType) errors.push(`unsupported question type "${record.type ?? ''}"`);

      const questionImage = resolveImage(imagesDir, exam, record.question_image ?? '');
      const answerImage = resolveImage(imagesDir, exam, record.answer_image ?? '');
      if (questionImage.error) errors.push(`question_image: ${questionImage.error}`);
      if (answerImage.error) errors.push(`answer_image: ${answerImage.error}`);

      if (errors.length > 0 || !externalId || !questionType) {
        rowErrors.push({ sourceFile: csvPath, row, externalId, exam, questionNumber: Number.isInteger(questionNumber) ? questionNumber : null, errors });
        return;
      }

      // The text was read from the PDF; repair its systematic 0 -> @ / e misreadings.
      const questionText = repairOcrDigits(decodeLiteralLineBreaks((record.question ?? '').trim()));
      const codeBlock = repairOcrDigits(decodeLiteralLineBreaks(record.code_block ?? '').replace(/^\n+|\s+$/g, ''));
      const rawOptions = repairOcrDigits((record.options ?? '').trim());
      const rawCorrectAnswer = repairOcrDigits((record.correct_answer ?? '').trim());
      const sourceCategory = (record.category ?? '').trim() || null;
      const explanation = repairOcrDigits(decodeLiteralLineBreaks((record.explanation ?? '').trim()));
      const suggestion = suggestTopicDay({ questionText, codeBlock, sourceCategory, rawOptions, explanation });
      const categoryDomain = domainFromCategory(sourceCategory);
      const domain = categoryDomain ?? (suggestion ? domainForCourseDay(suggestion.day) : null);
      const sideKey = keyOf(exam, questionNumber);
      const reviewFlags = [...(side.review.get(sideKey) ?? [])];
      const pageInfo = side.pages.get(sideKey);
      if (pageInfo?.note) reviewFlags.push({ issue: pageInfo.note, source: 'page_map.csv' });

      let answerKnown = true;
      let options: ArchiveCandidate['options'] = [];
      let dragDrop: DragDropSpec | null = null;
      if (questionType === 'SINGLE_CHOICE' || questionType === 'MULTIPLE_CHOICE') {
        const parsedOptions = parseChoiceOptions(rawOptions);
        const answer = parseChoiceAnswer(rawCorrectAnswer);
        answerKnown = answer.known;
        options = parsedOptions.options.map((option, order) => ({
          ...option,
          isCorrect: answer.known && answer.labels.includes(option.label),
          order,
        }));
      } else if (questionType === 'DRAG_AND_DROP') {
        dragDrop = parseDragDrop(rawOptions, rawCorrectAnswer);
        answerKnown = dragDrop.answerKnown;
      } else {
        answerKnown = !/^unknown$/i.test(rawCorrectAnswer) && rawCorrectAnswer !== '';
      }

      const categoryProblem = !sourceCategory ? 'category is empty' : !categoryDomain ? `category "${sourceCategory}" does not match a CCNA domain` : null;
      if (categoryProblem && domain && suggestion) warnings.push(`${categoryProblem}; domain taken from the suggested course day ${suggestion.day}`);
      else if (categoryProblem) warnings.push(`${categoryProblem}; assign a domain in the question bank`);
      if (!questionImage.ref) warnings.push('no question image');
      if (!answerImage.ref) warnings.push('no answer image');
      for (const flag of reviewFlags) warnings.push(`OCR review: ${flag.issue}`);

      const candidate: ArchiveCandidate = {
        externalId,
        sourceFile: csvPath,
        row,
        exam,
        questionNumber,
        questionType,
        questionText,
        codeBlock: codeBlock || null,
        explanation,
        referencesText: (record.reference ?? '').trim() || null,
        sourceCategory,
        domain,
        suggestedTopicDay: suggestion?.day ?? null,
        rawOptions,
        rawCorrectAnswer,
        answerKnown,
        options,
        dragDrop,
        questionImage: questionImage.ref,
        answerImage: answerImage.ref,
        exhibitRequired: questionType !== 'LAB' && detectsExhibit(questionText),
        reviewFlags,
        sourcePages: pageInfo?.pages || null,
        warnings,
        ineligibleReasons: [],
      };
      candidate.ineligibleReasons = mockIneligibility({
        questionType,
        questionText,
        domain,
        answerKnown,
        rawOptions: questionType === 'LAB' || questionType === 'OTHER' ? null : rawOptions,
        rawCorrectAnswer: questionType === 'LAB' || questionType === 'OTHER' ? null : rawCorrectAnswer,
        options,
        dragDrop,
        exhibitRequired: candidate.exhibitRequired,
        exhibitApprovedAt: null,
        exhibitImagePath: null,
        questionImagePath: questionImage.ref?.assetPath ?? null,
        reviewFlags,
        reviewResolvedAt: null,
      });
      candidates.push(candidate);
    });
  }

  return { layout, candidates, rowErrors, archiveWarnings, totalRows };
}
