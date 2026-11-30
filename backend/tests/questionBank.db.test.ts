import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { hasTestDatabase, importSyntheticArchive, resetDatabase } from './support/db';

describe.skipIf(!hasTestDatabase)('question bank filters and corrections (database)', () => {
  let app: Parameters<typeof request>[0];
  const byExternalId = async (externalId: string) => {
    const list = await request(app).get('/api/questions').query({ search: externalId });
    return list.body.data.find((question: { externalId: string }) => question.externalId === externalId);
  };

  beforeAll(async () => {
    await resetDatabase();
    const { createApp } = await import('../src/app');
    app = createApp();
    await importSyntheticArchive(app);
  });

  it('filters imported questions by source exam, domain, type and warnings', async () => {
    const examB = await request(app).get('/api/questions').query({ sourceExam: 'Exam B' });
    expect(examB.body.data.map((question: { externalId: string }) => question.externalId)).toEqual(['exam-b-q01', 'exam-b-q02', 'exam-b-q03', 'exam-b-q04']);
    const unassigned = await request(app).get('/api/questions').query({ domain: 'UNASSIGNED' });
    expect(unassigned.body.data.map((question: { externalId: string }) => question.externalId).sort()).toEqual(['exam-a-q01', 'exam-a-q06']);
    const dragDrop = await request(app).get('/api/questions').query({ questionType: 'DRAG_AND_DROP' });
    expect(dragDrop.body.data).toHaveLength(3);
    const flagged = await request(app).get('/api/questions').query({ hasReviewFlags: 'true' });
    expect(flagged.body.data.map((question: { externalId: string }) => question.externalId).sort()).toEqual(['exam-a-q03', 'exam-b-q01', 'exam-b-q04']);
    const unknown = await request(app).get('/api/questions').query({ ineligibleReason: 'UNKNOWN_ANSWER' });
    expect(unknown.body.data.map((question: { externalId: string }) => question.externalId)).toEqual(['exam-a-q04']);
  });

  it('exposes source metadata, OCR warnings and ineligibility reasons', async () => {
    const q3 = await byExternalId('exam-a-q03');
    expect(q3.source).toMatchObject({ exam: 'Exam A', questionNumber: 3, category: 'IP Connectivity' });
    expect(q3.reviewFlags).toEqual([{ issue: 'Choice labels or text need review against the image.', source: 'review.csv' }]);
    expect(q3.mockEligible).toBe(false);
    expect(q3.images.question).toMatch(/\/images\/question$/);
    expect(q3.images.answer).toBeNull();
    const b3 = await byExternalId('exam-b-q03');
    expect(b3.dragDrop.validated).toBe(false);
    expect(b3.ineligibleReasons[0].code).toBe('DRAG_DROP_UNVALIDATED');
  });

  it('summarizes the bank by exam, domain and reason', async () => {
    const summary = await request(app).get('/api/questions/summary');
    expect(summary.body.data).toMatchObject({ total: 10, imported: 10 });
    expect(summary.body.data.sourceExams.map((exam: { exam: string; total: number }) => [exam.exam, exam.total])).toEqual([['Exam A', 6], ['Exam B', 4]]);
    expect(summary.body.data.byDomain.UNASSIGNED).toBe(2);
    expect(summary.body.data.ineligibleByReason.UNKNOWN_ANSWER).toBe(1);
  });

  it('corrects domains, unknown answers and OCR review state through validation', async () => {
    const q6 = await byExternalId('exam-a-q06');
    const domainFix = await request(app).patch(`/api/questions/${q6.id}`).send({ domain: 'IP_CONNECTIVITY' });
    expect(domainFix.body.data.domain).toBe('IP_CONNECTIVITY');
    expect(domainFix.body.data.ineligibleReasons.map((reason: { code: string }) => reason.code)).toEqual(['EXHIBIT_NOT_APPROVED']);

    const q4 = await byExternalId('exam-a-q04');
    const badKey = await request(app).patch(`/api/questions/${q4.id}`).send({ rawCorrectAnswer: 'C' });
    expect(badKey.body.data.ineligibleReasons.map((reason: { code: string }) => reason.code)).toContain('INVALID_ANSWER_KEY');
    const answerFix = await request(app).patch(`/api/questions/${q4.id}`).send({ rawCorrectAnswer: 'B' });
    expect(answerFix.body.data.mockEligible).toBe(true);
    expect(answerFix.body.data.options.find((option: { isCorrect: boolean }) => option.isCorrect).label).toBe('B');

    const q3 = await byExternalId('exam-a-q03');
    const resolved = await request(app).patch(`/api/questions/${q3.id}`).send({ reviewResolved: true });
    expect(resolved.body.data.mockEligible).toBe(true);

    const b3 = await byExternalId('exam-b-q03');
    const mapping = await request(app).patch(`/api/questions/${b3.id}`).send({ rawCorrectAnswer: 'one -> alpha || two -> beta' });
    expect(mapping.body.data.dragDrop.validated).toBe(true);
    expect(mapping.body.data.mockEligible).toBe(true);
  });

  it('rejects unknown fields and option edits on course questions', async () => {
    const { prisma } = await import('../src/config/prisma');
    const topic = await prisma.topic.create({ data: { dayNumber: 7, name: 'IPv4', slug: 'day-7-ipv4', order: 7 } });
    const course = await prisma.question.create({ data: { topicId: topic.id, questionText: 'Course Q', questionType: 'SINGLE_CHOICE', explanation: 'E', domain: 'NETWORK_FUNDAMENTALS' } });
    expect((await request(app).patch(`/api/questions/${course.id}`).send({ rawOptions: 'A. x || B. y' })).status).toBe(409);
    expect((await request(app).patch(`/api/questions/${course.id}`).send({ isCorrect: true })).status).toBe(422);
    expect((await request(app).patch(`/api/questions/${course.id}`).send({ domain: 'IP_SERVICES' })).body.data.domain).toBe('IP_SERVICES');
  });
});
