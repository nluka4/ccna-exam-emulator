import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { hasTestDatabase, importSyntheticArchive, resetDatabase } from './support/db';

const DOMAINS = ['NETWORK_FUNDAMENTALS', 'NETWORK_ACCESS', 'IP_CONNECTIVITY', 'IP_SERVICES', 'SECURITY_FUNDAMENTALS', 'AUTOMATION_PROGRAMMABILITY'] as const;

describe.skipIf(!hasTestDatabase)('CCNA mock exam lifecycle (database)', () => {
  let app: Parameters<typeof request>[0];

  async function seedChoiceQuestions(perDomain: number) {
    const { prisma } = await import('../src/config/prisma');
    for (const domain of DOMAINS) {
      for (let index = 0; index < perDomain; index += 1) {
        await prisma.question.create({
          data: {
            externalId: `synthetic-${domain}-${index}`,
            questionText: `Synthetic ${domain} question ${index}?`,
            questionType: 'SINGLE_CHOICE',
            explanation: `Because ${domain} ${index}.`,
            domain,
            options: { create: [{ label: 'A', text: 'Right', isCorrect: true, order: 0 }, { label: 'B', text: 'Wrong', isCorrect: false, order: 1 }, { label: 'C', text: 'Also wrong', isCorrect: false, order: 2 }] },
          },
        });
      }
    }
  }

  /** The correct submission for the current question, read from the stored snapshot. */
  async function correctSubmission(attemptId: string, position: number) {
    const { prisma } = await import('../src/config/prisma');
    const row = await prisma.examAttemptQuestion.findFirstOrThrow({ where: { attemptId, position } });
    const snapshot = row.questionSnapshot as { questionType: string };
    return snapshot.questionType === 'DRAG_AND_DROP'
      ? { dragDropResponse: row.correctAnswersSnapshot as Array<{ targetId: string; itemId: string }> }
      : { selectedOptionLabels: row.correctAnswersSnapshot as string[] };
  }

  beforeAll(async () => {
    await resetDatabase();
    const { createApp } = await import('../src/app');
    app = createApp();
    await importSyntheticArchive(app);
  });

  it('refuses to start when the bank is short and reports the deficits', async () => {
    const response = await request(app).post('/api/mock-exams').send({ questionCount: 100 });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('INSUFFICIENT_QUESTIONS');
    expect(response.body.error.details.domains.find((domain: { domain: string }) => domain.domain === 'IP_CONNECTIVITY').deficit).toBe(25);
  });

  let mockId: string;
  it('starts a blueprint-weighted, timed mock showing only the current question', async () => {
    await seedChoiceQuestions(3);
    const response = await request(app).post('/api/mock-exams').send({ questionCount: 6 });
    expect(response.status).toBe(201);
    const state = response.body.data;
    mockId = state.id;
    expect(state).toMatchObject({ mode: 'MOCK', status: 'IN_PROGRESS', totalQuestions: 6, currentPosition: 1, durationMinutes: 120, questions: [] });
    expect(state.domainQuotas).toEqual({ NETWORK_FUNDAMENTALS: 1, NETWORK_ACCESS: 1, IP_CONNECTIVITY: 1, IP_SERVICES: 1, SECURITY_FUNDAMENTALS: 1, AUTOMATION_PROGRAMMABILITY: 1 });
    expect(new Date(state.deadlineAt).getTime() - Date.now()).toBeGreaterThan(119 * 60_000);
    expect(state.current.position).toBe(1);
    for (const leaked of ['correctOptionLabels', 'correctDragDrop', 'explanation', 'answerImageUrl', 'isCorrect']) expect(JSON.stringify(state)).not.toContain(leaked);

    const { prisma } = await import('../src/config/prisma');
    const rows = await prisma.examAttemptQuestion.findMany({ where: { attemptId: mockId } });
    const domains = rows.map((row) => (row.questionSnapshot as { domain: string }).domain).sort();
    expect(domains).toEqual([...DOMAINS].sort());
    expect(new Set(rows.map((row) => row.questionId)).size).toBe(6);

    // The generic attempt endpoint does not reveal questions beyond the current one either.
    const generic = await request(app).get(`/api/exams/${mockId}`);
    expect(generic.body.data.questions).toHaveLength(1);
  });

  it('allows only one running mock and keeps practice endpoints away from it', async () => {
    const second = await request(app).post('/api/mock-exams').send({ questionCount: 6 });
    expect(second.status).toBe(409);
    expect(second.body.error.details.attemptId).toBe(mockId);
    const state = await request(app).get(`/api/mock-exams/${mockId}`);
    const practiceAnswer = await request(app).put(`/api/exams/${mockId}/answers/${state.body.data.current.attemptQuestionId}`).send({ selectedOptionLabels: ['A'] });
    expect(practiceAnswer.status).toBe(409);
    expect((await request(app).post(`/api/exams/${mockId}/finish`)).status).toBe(409);
  });

  it('edits the current answer until Next, then locks it and resumes at the right question', async () => {
    const wrong = await request(app).put(`/api/mock-exams/${mockId}/questions/1/answer`).send(await correctSubmission(mockId, 1));
    expect(wrong.status).toBe(200);
    expect(wrong.body.data.current.answered).toBe(true);
    expect((await request(app).put(`/api/mock-exams/${mockId}/questions/2/answer`).send({ selectedOptionLabels: ['A'] })).status).toBe(409);

    const next = await request(app).post(`/api/mock-exams/${mockId}/advance`).send({ fromPosition: 1 });
    expect(next.body.data.currentPosition).toBe(2);
    const retry = await request(app).post(`/api/mock-exams/${mockId}/advance`).send({ fromPosition: 1 });
    expect(retry.body.data.currentPosition).toBe(2);
    const locked = await request(app).put(`/api/mock-exams/${mockId}/questions/1/answer`).send({ selectedOptionLabels: ['B'] });
    expect(locked.status).toBe(409);
    expect(locked.body.error.code).toBe('QUESTION_LOCKED');

    // Answer 2 and "refresh": the state comes back at question 2 with the saved response.
    await request(app).put(`/api/mock-exams/${mockId}/questions/2/answer`).send(await correctSubmission(mockId, 2));
    const refreshed = await request(app).get(`/api/mock-exams/${mockId}`);
    expect(refreshed.body.data.currentPosition).toBe(2);
    expect(refreshed.body.data.current.answered).toBe(true);
    const active = await request(app).get('/api/mock-exams/active');
    expect(active.body.data.id).toBe(mockId);
  });

  it('finalizes automatically at the server deadline; unanswered questions are incorrect', async () => {
    const { prisma } = await import('../src/config/prisma');
    await prisma.examAttempt.update({ where: { id: mockId }, data: { deadlineAt: new Date(Date.now() - 1000) } });
    const late = await request(app).put(`/api/mock-exams/${mockId}/questions/2/answer`).send({ selectedOptionLabels: ['B'] });
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('EXAM_EXPIRED');
    const state = await request(app).get(`/api/mock-exams/${mockId}`);
    expect(state.body.data).toMatchObject({ status: 'COMPLETED', autoSubmitted: true, totalQuestions: 6, correctAnswers: 2, missedAnswers: 4 });
    expect(state.body.data.questions.filter((question: { answered: boolean }) => !question.answered)).toHaveLength(4);
    expect(state.body.data.domainResults).toHaveLength(6);
    const again = await request(app).post(`/api/mock-exams/${mockId}/submit`);
    expect(again.body.data.correctAnswers).toBe(2);
    expect((await request(app).get('/api/mock-exams/active')).body.data).toBeNull();
  });

  it('sweeps expired attempts without any client request', async () => {
    const started = await request(app).post('/api/mock-exams').send({ questionCount: 6 });
    const { prisma } = await import('../src/config/prisma');
    await prisma.examAttempt.update({ where: { id: started.body.data.id }, data: { deadlineAt: new Date(Date.now() - 1000) } });
    const { finalizeExpiredAttempts } = await import('../src/services/mock/mockExamService');
    expect(await finalizeExpiredAttempts()).toBe(1);
    const row = await prisma.examAttempt.findUniqueOrThrow({ where: { id: started.body.data.id } });
    expect(row.status).toBe('COMPLETED');
    expect(row.correctAnswers).toBe(0);
  });

  it('completes a full mock with per-domain results, answer images, and stable reviews', async () => {
    const started = await request(app).post('/api/mock-exams').send({ questionCount: 6 });
    const id = started.body.data.id;
    let state = started.body.data;
    for (let position = 1; position <= 6; position += 1) {
      expect(state.currentPosition).toBe(position);
      const answer = position === 3 ? undefined : await correctSubmission(id, position);
      const response = await request(app).post(`/api/mock-exams/${id}/advance`).send({ fromPosition: position, ...(answer ? { answer } : {}) });
      expect(response.status).toBe(200);
      state = response.body.data;
    }
    expect(state).toMatchObject({ status: 'COMPLETED', autoSubmitted: false, correctAnswers: 5, missedAnswers: 1, percentage: 83.33 });
    expect(state.domainResults.reduce((sum: number, domain: { total: number }) => sum + domain.total, 0)).toBe(6);
    const third = state.questions.find((question: { position: number }) => question.position === 3);
    expect(third).toMatchObject({ answered: false, isCorrect: false });
    for (const question of state.questions) expect(question.explanation).toBeTypeOf('string');

    const history = await request(app).get('/api/exams');
    expect(history.body.data.find((item: { id: string }) => item.id === id).mode).toBe('MOCK');

    // Editing the bank afterwards does not change the completed review.
    const { prisma } = await import('../src/config/prisma');
    const first = await prisma.examAttemptQuestion.findFirstOrThrow({ where: { attemptId: id, position: 1 } });
    await prisma.question.update({ where: { id: first.questionId! }, data: { questionText: 'Edited after the exam' } });
    const review = await request(app).get(`/api/mock-exams/${id}`);
    expect(review.body.data.questions[0].questionText).not.toBe('Edited after the exam');
  });

  it('serves answer images in the completed review of imported questions', async () => {
    const { prisma } = await import('../src/config/prisma');
    // Keep only the imported question with an answer image eligible in its domain.
    await prisma.question.deleteMany({ where: { externalId: { startsWith: 'synthetic-AUTOMATION' } } });
    await seedChoiceQuestions(0);
    const imported = await prisma.question.findUniqueOrThrow({ where: { externalId: 'exam-b-q04' } });
    expect(imported.answerImagePath).toBe('exam-b/q04_answer.png');
    const started = await request(app).post('/api/mock-exams').send({ questionCount: 6 });
    expect(started.status).toBe(201);
    const id = started.body.data.id;
    const submitted = await request(app).post(`/api/mock-exams/${id}/submit`);
    const auto = submitted.body.data.questions.find((question: { domain: string }) => question.domain === 'AUTOMATION_PROGRAMMABILITY');
    expect(auto.source.externalId).toBe('exam-b-q04');
    const image = await request(app).get(auto.answerImageUrl);
    expect(image.status).toBe(200);
    expect(image.body.toString()).toContain('B-q04_answer.png');
  });
});
