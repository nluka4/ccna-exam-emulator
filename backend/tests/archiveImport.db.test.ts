import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { hasTestDatabase, resetDatabase } from './support/db';
import { buildZip, syntheticArchiveFiles } from './support/archiveFixture';

describe.skipIf(!hasTestDatabase)('converted archive import (database)', () => {
  let app: Parameters<typeof request>[0];
  let zip: Buffer;

  beforeAll(async () => {
    await resetDatabase();
    const { createApp } = await import('../src/app');
    app = createApp();
    zip = await buildZip(syntheticArchiveFiles());
  });

  async function preview() {
    const response = await request(app).post('/api/import/archive').attach('file', zip, 'converted.zip');
    expect(response.status).toBe(201);
    return response.body.data;
  }

  it('previews counts by exam and type with row-level warnings before writing', async () => {
    const { prisma } = await import('../src/config/prisma');
    const data = await preview();
    expect(data.totals).toMatchObject({ rows: 12, newRows: 10, duplicates: 0, errors: 2 });
    expect(data.exams.map((exam: { exam: string; rows: number }) => [exam.exam, exam.rows])).toEqual([['Exam A', 8], ['Exam B', 4]]);
    expect(data.exams[0].byType).toMatchObject({ SINGLE_CHOICE: 3, LAB: 1, DRAG_AND_DROP: 1, MULTIPLE_CHOICE: 1 });
    expect(data.rows.find((row: { externalId: string }) => row.externalId === 'exam-a-q03').warnings).toContain('no answer image');
    expect(await prisma.question.count()).toBe(0);
  });

  it('imports valid rows, stores images per exam, and reports failed rows', async () => {
    const { prisma } = await import('../src/config/prisma');
    const { dataPaths } = await import('../src/config/dataPaths');
    const { token } = await preview();
    const commit = await request(app).post(`/api/import/archive/${token}/commit`);
    expect(commit.status).toBe(201);
    expect(commit.body.data).toMatchObject({ importedCount: 10, skippedDuplicates: 0, failedCount: 2 });
    expect(commit.body.data.failed.map((row: { externalId: string }) => row.externalId).sort()).toEqual(['exam-a-q07', 'exam-a-q08']);

    const a1 = path.join(dataPaths.assets(), 'exam-a', 'q01_question.png');
    const b1 = path.join(dataPaths.assets(), 'exam-b', 'q01_question.png');
    expect(fs.readFileSync(a1).toString('utf-8')).toContain('A-q01_question.png');
    expect(fs.readFileSync(b1).toString('utf-8')).toContain('B-q01_question.png');

    const q2 = await prisma.question.findUniqueOrThrow({ where: { externalId: 'exam-a-q02' }, include: { options: true } });
    expect(q2).toMatchObject({
      topicId: null,
      sourceExam: 'Exam A',
      sourceQuestionNumber: 2,
      domain: 'NETWORK_FUNDAMENTALS',
      questionImagePath: 'exam-a/q02_question.png',
      answerImagePath: 'exam-a/q02_answer.png',
      sourcePages: '3-4',
    });
    expect(q2.options.find((option) => option.isCorrect)?.label).toBe('B');
    const q3 = await prisma.question.findUniqueOrThrow({ where: { externalId: 'exam-a-q03' } });
    expect(q3.answerImagePath).toBeNull();
    expect(q3.reviewFlags).toEqual([{ issue: 'Choice labels or text need review against the image.', source: 'review.csv' }]);

    const batch = await prisma.importBatch.findFirstOrThrow({ where: { sourceKind: 'CONVERTED_ARCHIVE' } });
    expect(fs.existsSync(path.join(dataPaths.root(), batch.storagePath ?? '', 'Exam_A', 'exam_A.csv'))).toBe(true);
    // The preview is consumed: committing the same token again is rejected cleanly.
    expect((await request(app).post(`/api/import/archive/${token}/commit`)).status).toBe(404);
  });

  it('retrying the same archive skips duplicates and preserves edits', async () => {
    const { prisma } = await import('../src/config/prisma');
    await prisma.question.update({ where: { externalId: 'exam-b-q01' }, data: { questionText: 'Edited by me', domain: 'NETWORK_ACCESS' } });
    const data = await preview();
    expect(data.totals).toMatchObject({ newRows: 0, duplicates: 10, errors: 2 });
    const commit = await request(app).post(`/api/import/archive/${data.token}/commit`);
    expect(commit.body.data).toMatchObject({ importedCount: 0, skippedDuplicates: 10 });
    const edited = await prisma.question.findUniqueOrThrow({ where: { externalId: 'exam-b-q01' } });
    expect(edited).toMatchObject({ questionText: 'Edited by me', domain: 'NETWORK_ACCESS' });
    expect(await prisma.question.count()).toBe(10);
  });

  it('rejects non-zip uploads and unknown previews', async () => {
    const wrongType = await request(app).post('/api/import/archive').attach('file', Buffer.from('a,b'), 'data.csv');
    expect(wrongType.status).toBe(415);
    const unknown = await request(app).post('/api/import/archive/00000000-0000-0000-0000-000000000000/commit');
    expect(unknown.status).toBe(404);
  });

  it('keeps the legacy CSV import working', async () => {
    const { prisma } = await import('../src/config/prisma');
    await prisma.topic.create({ data: { dayNumber: 1, name: 'Network Devices', slug: 'day-1-network-devices', order: 1 } });
    const csv = [
      'external_id,day_number,topic,question_type,question,option_a,option_b,option_c,option_d,option_e,option_f,correct_answers,explanation',
      'LEG-1,1,Network Devices,SINGLE_CHOICE,"Which device, at Layer 2, forwards frames?","Router","Switch","","","","","B","Switches forward frames."',
    ].join('\n');
    const response = await request(app).post('/api/import/questions').attach('file', Buffer.from(csv), 'legacy.csv');
    expect(response.status).toBe(201);
    expect(response.body.data.importedCount).toBe(1);
    const legacy = await prisma.question.findUniqueOrThrow({ where: { externalId: 'LEG-1' }, include: { topic: true } });
    expect(legacy.topic?.dayNumber).toBe(1);
    expect(legacy.domain).toBe('NETWORK_FUNDAMENTALS');
  });
});
