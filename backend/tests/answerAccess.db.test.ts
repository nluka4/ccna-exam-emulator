import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { hasTestDatabase, importSyntheticArchive, resetDatabase } from './support/db';
import { tinyPng } from './support/archiveFixture';

describe.skipIf(!hasTestDatabase)('question rendering, drag-and-drop scoring and answer access (database)', () => {
  let app: Parameters<typeof request>[0];
  let attemptId: string;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    await resetDatabase();
    const { createApp } = await import('../src/app');
    app = createApp();
    await importSyntheticArchive(app);
    const { prisma } = await import('../src/config/prisma');
    for (const question of await prisma.question.findMany()) ids[question.externalId ?? ''] = question.id;

    // Build an attempt directly from imported questions (choice + drag-and-drop).
    const { questionRepository } = await import('../src/repositories/questionRepository');
    const { buildSnapshot } = await import('../src/services/exam/attemptSnapshots');
    const { examRepository } = await import('../src/repositories/examRepository');
    const picked = await Promise.all(['exam-a-q02', 'exam-a-q05', 'exam-b-q02'].map((id) => questionRepository.findById(ids[id]!)));
    const attempt = await examRepository.createAttempt({
      mode: 'PRACTICE',
      totalQuestions: 3,
      randomizeQuestions: false,
      randomizeAnswers: false,
      questions: picked.map((question, index) => buildSnapshot(question!, index + 1, false)),
    });
    attemptId = attempt.id;
  });

  const questionAt = async (position: number) => {
    const attempt = await request(app).get(`/api/exams/${attemptId}`);
    return attempt.body.data.questions.find((question: { position: number }) => position === question.position);
  };

  it('keeps answer keys, explanations and answer media out of active-attempt responses', async () => {
    const response = await request(app).get(`/api/exams/${attemptId}`);
    const body = JSON.stringify(response.body);
    for (const leaked of ['correctOptionLabels', 'correctDragDrop', 'explanation', 'answerImageUrl', 'questionImageUrl', 'isCorrect', 'Switches work at Layer 2', 'referencesText']) {
      expect(body).not.toContain(leaked);
    }
    const dnd = response.body.data.questions[1];
    expect(dnd.dragDrop.mode).toBe('TARGET');
    expect(dnd.dragDrop.targets.map((target: { text: string }) => target.text)).toEqual(['your password', 'your fingerprint', 'your PIN']);
    expect(response.body.data.questions[2].dragDrop.mode).toBe('CATEGORY');
  });

  it('refuses answer images and original screenshots while the attempt is active', async () => {
    const first = await questionAt(1);
    expect((await request(app).get(`/api/exams/${attemptId}/questions/${first.attemptQuestionId}/answer-image`)).status).toBe(403);
    expect((await request(app).get(`/api/exams/${attemptId}/questions/${first.attemptQuestionId}/question-image`)).status).toBe(403);
    // The cleaned picture (no header, no answer choices) is part of the question itself.
    expect(first.pictureUrl).toMatch(/\/picture$/);
    const picture = await request(app).get(first.pictureUrl);
    expect(picture.status).toBe(200);
    expect(picture.headers['content-type']).toBe('image/png');
    expect((await request(app).get(`/api/questions/${ids['exam-a-q02']}/images/picture`)).status).toBe(200);
    // The bank also hides the answer and images of questions in a running exam.
    expect((await request(app).get(`/api/questions/${ids['exam-a-q02']}/images/answer`)).status).toBe(403);
    expect((await request(app).get(`/api/questions/${ids['exam-a-q02']}/images/question`)).status).toBe(403);
    const bank = await request(app).get(`/api/questions/${ids['exam-a-q02']}`);
    expect(bank.body.data.lockedByActiveAttempt).toBe(true);
    expect(bank.body.data.options.some((option: { isCorrect: boolean }) => option.isCorrect)).toBe(false);
    expect(bank.body.data.explanation).toBe('');
    // Questions outside the attempt stay fully visible.
    const free = await request(app).get(`/api/questions/${ids['exam-b-q01']}/images/question`);
    expect(free.status).toBe(200);
    expect(free.headers['content-type']).toBe('image/png');
  });

  it('validates and stores drag-and-drop responses', async () => {
    const dnd = await questionAt(2);
    const url = `/api/exams/${attemptId}/answers/${dnd.attemptQuestionId}`;
    expect((await request(app).put(url).send({ dragDropResponse: [{ targetId: 't1', itemId: 'i9' }] })).status).toBe(422);
    expect((await request(app).put(url).send({ selectedOptionLabels: ['A'] })).status).toBe(422);
    const saved = await request(app).put(url).send({ dragDropResponse: [{ targetId: 't1', itemId: 'i3' }, { targetId: 't2', itemId: 'i1' }, { targetId: 't3', itemId: 'i3' }] });
    expect(saved.status).toBe(200);
    expect(saved.body.data.answered).toBe(true);

    const categories = await questionAt(3);
    const categoryUrl = `/api/exams/${attemptId}/answers/${categories.attemptQuestionId}`;
    // Category mode: an item may be placed only once; categories hold several items.
    expect((await request(app).put(categoryUrl).send({ dragDropResponse: [{ targetId: 't1', itemId: 'i1' }, { targetId: 't2', itemId: 'i1' }] })).status).toBe(422);
    const wrong = await request(app).put(categoryUrl).send({ dragDropResponse: [{ targetId: 't1', itemId: 'i1' }, { targetId: 't2', itemId: 'i3' }] });
    expect(wrong.status).toBe(200);

    const choice = await questionAt(1);
    expect((await request(app).put(`/api/exams/${attemptId}/answers/${choice.attemptQuestionId}`).send({ selectedOptionLabels: ['B'] })).status).toBe(200);
  });

  it('scores exact drag-and-drop mappings and opens answer material after completion', async () => {
    const finished = await request(app).post(`/api/exams/${attemptId}/finish`);
    expect(finished.status).toBe(200);
    const [choice, dnd, categories] = finished.body.data.questions;
    expect(choice.isCorrect).toBe(true);
    expect(dnd.isCorrect).toBe(true);
    expect(dnd.correctDragDrop).toHaveLength(3);
    expect(categories.isCorrect).toBe(false);
    expect(finished.body.data.correctAnswers).toBe(2);
    expect(choice.explanation).toContain('Switches work at Layer 2.');
    expect(choice.referencesText).toBe('Synthetic ref 1 | Synthetic ref 2');

    const answer = await request(app).get(choice.answerImageUrl);
    expect(answer.status).toBe(200);
    expect(answer.body.toString()).toContain('A-q02_answer.png');
    expect(categories.answerImageUrl).toBeNull();
    // Finishing again is a no-op.
    const again = await request(app).post(`/api/exams/${attemptId}/finish`);
    expect(again.body.data.correctAnswers).toBe(2);
    expect((await request(app).get(`/api/questions/${ids['exam-a-q02']}/images/answer`)).status).toBe(200);
  });

  it('approves spoiler-free exhibits by upload or by inspected original image', async () => {
    const q6 = ids['exam-a-q06']!;
    expect((await request(app).post(`/api/questions/${q6}/exhibit`).attach('file', Buffer.from('not an image'), 'x.png')).status).toBe(422);
    const uploaded = await request(app).post(`/api/questions/${q6}/exhibit`).attach('file', tinyPng('exhibit'), 'crop.png');
    expect(uploaded.status).toBe(200);
    expect(uploaded.body.data.exhibitApprovedAt).not.toBeNull();
    expect(uploaded.body.data.ineligibleReasons.map((reason: { code: string }) => reason.code)).not.toContain('EXHIBIT_NOT_APPROVED');
    const image = await request(app).get(`/api/questions/${q6}/images/exhibit`);
    expect(image.body.toString()).toContain('#exhibit');
    const revoked = await request(app).delete(`/api/questions/${q6}/exhibit`);
    // The question has its own picture, which exams show without header and choices.
    expect(revoked.body.data.ineligibleReasons.map((reason: { code: string }) => reason.code)).not.toContain('EXHIBIT_NOT_APPROVED');
    expect(revoked.body.data.images.picture).toMatch(/images\/picture$/);
    const original = await request(app).post(`/api/questions/${q6}/exhibit`).send({ useQuestionImage: true });
    expect(original.status).toBe(200);
    expect(original.body.data.images.exhibit).toMatch(/images\/exhibit$/);
    // The approved "original" is the cleaned copy, never the page with its header.
    expect((await request(app).get(`/api/questions/${q6}/images/exhibit`)).body.toString()).not.toContain('#A-q06_question.png');
  });
});
