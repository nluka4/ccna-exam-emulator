import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { buildExternalId, parseConvertedArchive } from '../src/services/archive/convertedArchive';
import { extractZipSafely, sanitizeEntryName } from '../src/services/archive/zipExtractor';
import { buildZip, renameEntry, syntheticArchiveFiles, tinyPng } from './support/archiveFixture';

function parseFixture() {
  const files = syntheticArchiveFiles();
  const map = new Map(files.map((file) => [file.path, file.content]));
  return parseConvertedArchive(files.map((file) => file.path), (relative) => String(map.get(relative)));
}

describe('converted archive parsing', () => {
  it('builds stable source-qualified IDs', () => {
    expect(buildExternalId('Exam A', 1)).toBe('exam-a-q01');
    expect(buildExternalId('Exam E', 74)).toBe('exam-e-q74');
  });

  it('parses both exams and keeps repeated image names apart by exam', () => {
    const parsed = parseFixture();
    expect(parsed.totalRows).toBe(12);
    expect(parsed.layout.csvFiles.map((file) => file.csvPath)).toEqual(['Exam_A/exam_A.csv', 'Exam_B/exam_B.csv']);
    const a1 = parsed.candidates.find((candidate) => candidate.externalId === 'exam-a-q01');
    const b1 = parsed.candidates.find((candidate) => candidate.externalId === 'exam-b-q01');
    expect(a1?.questionImage).toEqual({ archivePath: 'Exam_A/images/q01_question.png', assetPath: 'exam-a/q01_question.png' });
    expect(b1?.questionImage).toEqual({ archivePath: 'Exam_B/images/q01_question.png', assetPath: 'exam-b/q01_question.png' });
  });

  it('reports unsupported types and missing image files as row errors', () => {
    const parsed = parseFixture();
    expect(parsed.rowErrors.map((error) => error.externalId).sort()).toEqual(['exam-a-q07', 'exam-a-q08']);
    expect(parsed.rowErrors.find((error) => error.externalId === 'exam-a-q07')?.errors.join(' ')).toContain('unsupported question type');
    expect(parsed.rowErrors.find((error) => error.externalId === 'exam-a-q08')?.errors.join(' ')).toContain('was not found');
  });

  it('accepts empty answer images and decodes literal line breaks with indentation', () => {
    const parsed = parseFixture();
    const q3 = parsed.candidates.find((candidate) => candidate.externalId === 'exam-a-q03');
    expect(q3?.answerImage).toBeNull();
    expect(q3?.codeBlock).toBe('R1(config)#router ospf 1\n R1(config-router)#network 10.0.0.0 0.255.255.255 area 0');
    expect(q3?.warnings).toContain('no answer image');
  });

  it('preserves source metadata, references, review flags and page ranges', () => {
    const parsed = parseFixture();
    const q2 = parsed.candidates.find((candidate) => candidate.externalId === 'exam-a-q02');
    expect(q2).toMatchObject({
      exam: 'Exam A',
      questionNumber: 2,
      sourceCategory: 'Network Fundamentals',
      domain: 'NETWORK_FUNDAMENTALS',
      referencesText: 'Synthetic ref 1 | Synthetic ref 2',
      sourcePages: '3-4',
      explanation: 'Switches work at Layer 2.\nThey use MAC tables.',
    });
    expect(q2?.options.find((option) => option.isCorrect)?.label).toBe('B');
    expect(q2?.ineligibleReasons).toEqual([]);

    const q3 = parsed.candidates.find((candidate) => candidate.externalId === 'exam-a-q03');
    expect(q3?.reviewFlags).toEqual([{ issue: 'Choice labels or text need review against the image.', source: 'review.csv' }]);
    expect(q3?.ineligibleReasons.map((reason) => reason.code)).toContain('OCR_REVIEW_PENDING');

    const b4 = parsed.candidates.find((candidate) => candidate.externalId === 'exam-b-q04');
    expect(b4?.reviewFlags).toEqual([{ issue: 'Inferred boundary', source: 'page_map.csv' }]);
  });

  it('keeps UNKNOWN answers, labs, unmatched categories and bad mappings for review only', () => {
    const parsed = parseFixture();
    const reasons = (id: string) => parsed.candidates.find((candidate) => candidate.externalId === id)?.ineligibleReasons.map((reason) => reason.code) ?? [];
    expect(reasons('exam-a-q04')).toContain('UNKNOWN_ANSWER');
    expect(reasons('exam-a-q01')).toContain('UNSCORED_TYPE');
    // Exhibit-dependent, but its question picture is shown in exams.
    expect(reasons('exam-a-q06')).toEqual(['NO_DOMAIN']);
    expect(reasons('exam-b-q03')).toContain('DRAG_DROP_UNVALIDATED');
    expect(reasons('exam-a-q05')).toEqual([]);
    expect(reasons('exam-b-q02')).toEqual([]);
    const lab = parsed.candidates.find((candidate) => candidate.externalId === 'exam-a-q01');
    expect(lab?.answerKnown).toBe(false);
    expect(lab?.rawOptions).toContain('Task 1');
  });
});

describe('safe ZIP extraction', () => {
  const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ccna-zip-'));

  it('sanitizes entry names', () => {
    expect(sanitizeEntryName('Exam_A/images/q01.png')).toBe('Exam_A/images/q01.png');
    expect(sanitizeEntryName('./Exam_A//x.csv')).toBe('Exam_A/x.csv');
    expect(sanitizeEntryName('../evil.png')).toBeNull();
    expect(sanitizeEntryName('/etc/passwd')).toBeNull();
    expect(sanitizeEntryName('C:/evil.png')).toBeNull();
    expect(sanitizeEntryName('a\\b.png')).toBeNull();
  });

  it('extracts a valid archive and skips unsupported files', async () => {
    const dir = tmp();
    const zipPath = path.join(dir, 'ok.zip');
    fs.writeFileSync(zipPath, await buildZip([...syntheticArchiveFiles(), { path: 'notes/readme.txt', content: 'x' }]));
    const result = await extractZipSafely(zipPath, path.join(dir, 'out'));
    expect(result.files).toContain('Exam_B/images/q01_question.png');
    expect(result.skipped).toEqual([{ path: 'notes/readme.txt', reason: 'unsupported file type .txt' }]);
    expect(fs.readFileSync(path.join(dir, 'out', 'Exam_A', 'images', 'q01_question.png'))).toEqual(tinyPng('A-q01_question.png'));
  });

  it('rejects path traversal without writing outside the destination', async () => {
    const dir = tmp();
    const zipPath = path.join(dir, 'evil.zip');
    const zip = await buildZip([{ path: 'aa/evil.png', content: tinyPng('evil') }]);
    fs.writeFileSync(zipPath, renameEntry(zip, 'aa/evil.png', '../evil.png'));
    await expect(extractZipSafely(zipPath, path.join(dir, 'out'))).rejects.toThrow();
    expect(fs.existsSync(path.join(dir, 'evil.png'))).toBe(false);
  });

  it('rejects archives over the entry limit', async () => {
    const dir = tmp();
    const zipPath = path.join(dir, 'many.zip');
    fs.writeFileSync(zipPath, await buildZip([{ path: 'a.csv', content: 'x' }, { path: 'b.csv', content: 'y' }]));
    await expect(extractZipSafely(zipPath, path.join(dir, 'out'), {
      maxEntries: 1, maxFileBytes: 1024, maxTotalBytes: 2048, allowedExtensions: ['.csv'],
    })).rejects.toThrow(/more than 1 entries/);
  });
});
