import { randomUUID } from 'crypto';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { hasTestDatabase, resetDatabase } from './support/db';
import { definitionDirectory, PARTIAL, SOLUTION, syntheticLab } from './support/labFixture';

const DOMAINS = ['NETWORK_FUNDAMENTALS', 'NETWORK_ACCESS', 'IP_CONNECTIVITY', 'IP_SERVICES', 'SECURITY_FUNDAMENTALS', 'AUTOMATION_PROGRAMMABILITY'] as const;
const LAB_DOMAINS = ['NETWORK_ACCESS', 'NETWORK_ACCESS', 'IP_CONNECTIVITY', 'IP_SERVICES', 'IP_SERVICES', 'SECURITY_FUNDAMENTALS'] as const;

describe.skipIf(!hasTestDatabase)('mock exams with labs (database)', () => {
  let app: Parameters<typeof request>[0];
  const db = async () => (await import('../src/config/prisma')).prisma;
  const post = (url: string, body: object = {}) => request(app).post(url).send(body);
  const type = (sessionId: string, revision: number, lines: string[]) => post(`/api/labs/sessions/${sessionId}/commands`, { requestId: randomUUID(), revision, device: 'Left', lines });
  const rowsOf = async (attemptId: string) => (await db()).examAttemptQuestion.findMany({ where: { attemptId }, orderBy: { position: 'asc' }, include: { labSession: true } });
  const typeOf = (row: { questionSnapshot: unknown }) => (row.questionSnapshot as { questionType: string }).questionType;

  /** Moves to the first lab, skipping theory without an answer. */
  async function reachLab(id: string) {
    let state = (await request(app).get(`/api/mock-exams/${id}`)).body.data;
    while (state.current.questionType !== 'LAB') state = (await post(`/api/mock-exams/${id}/advance`, { fromPosition: state.currentPosition })).body.data;
    return state;
  }

  beforeAll(async () => {
    await resetDatabase();
    app = (await import('../src/app')).createApp();
    const prisma = await db();
    for (const domain of DOMAINS) await Promise.all(Array.from({ length: 22 }, (_, index) => prisma.question.create({
      data: {
        externalId: `theory-${domain}-${index}`, questionText: `Theory ${domain} ${index}?`, questionType: 'SINGLE_CHOICE', explanation: 'Because.', domain,
        options: { create: [{ label: 'A', text: 'Right', isCorrect: true, order: 0 }, { label: 'B', text: 'Wrong', isCorrect: false, order: 1 }] },
      },
    })));
    await prisma.question.create({ data: { externalId: 'theory-unknown', questionText: 'No key?', questionType: 'SINGLE_CHOICE', explanation: '', domain: 'NETWORK_ACCESS', answerKnown: false, options: { create: [{ label: 'A', text: 'x', isCorrect: false, order: 0 }] } } });
    for (const [index, domain] of LAB_DOMAINS.entries()) await prisma.question.create({ data: { externalId: `lab-${index}`, questionText: 'Imported lab text', rawOptions: 'Raw lab page', questionImagePath: 'pages/lab.png', questionType: 'LAB', explanation: '', answerKnown: false, domain } });
    await prisma.question.create({ data: { externalId: 'lab-without-definition', questionText: 'Imported lab text', questionType: 'LAB', explanation: '', answerKnown: false, domain: 'NETWORK_ACCESS' } });
    const { loadLabs } = await import('../src/labs/loader');
    await loadLabs(definitionDirectory(...LAB_DOMAINS.map((domain, index) => syntheticLab(`lab-${index}`, { domain }))), { dryRun: false });
  });

  it('counts verified labs separately from theory and recommends 4 for a full mock', async () => {
    const data = (await request(app).get('/api/mock-exams/availability').query({ questionCount: 75 })).body.data;
    expect(data).toMatchObject({ feasible: true, labCount: 4, recommendedLabCount: 4, totalLabs: 6, defaultLabCount: 4 });
    const access = data.domains.find((item: { domain: string }) => item.domain === 'NETWORK_ACCESS');
    // The unknown-key question and the lab without a definition never count.
    expect(access).toMatchObject({ eligible: 22, labs: 2 });
  });

  it.each([[75, 71], [74, 70]])('starts a %i item mock with 4 labs and %i theory questions', async (total, theory) => {
    const started = await post('/api/mock-exams', { questionCount: total, labCount: 4 });
    expect(started.status).toBe(201);
    expect(started.body.data).toMatchObject({ totalQuestions: total, labCount: 4 });
    const rows = await rowsOf(started.body.data.id);
    expect(rows.filter((row) => typeOf(row) === 'LAB')).toHaveLength(4);
    expect(rows.filter((row) => typeOf(row) !== 'LAB')).toHaveLength(theory);
    expect(new Set(rows.map((row) => row.questionId)).size).toBe(total);
    const perDomain = Object.fromEntries(DOMAINS.map((domain) => [domain, rows.filter((row) => (row.questionSnapshot as { domain: string }).domain === domain).length]));
    expect(perDomain).toEqual(started.body.data.domainQuotas);
    await post(`/api/mock-exams/${started.body.data.id}/submit`);
  });

  it('starts theory-only mocks and refuses impossible lab counts with an alternative', async () => {
    const theory = await post('/api/mock-exams', { questionCount: 10, labCount: 0 });
    expect(theory.body.data.labCount).toBe(0);
    await post(`/api/mock-exams/${theory.body.data.id}/submit`);
    const refused = await post('/api/mock-exams', { questionCount: 75, labCount: 7 });
    expect(refused.status).toBe(422);
    expect(refused.body.error.details).toMatchObject({ problem: 'Only 6 labs are ready.', alternatives: [{ questionCount: 75, labCount: 6 }] });
    expect((await post('/api/mock-exams', { questionCount: 3, labCount: 4 })).status).toBe(422);
    expect((await request(app).get('/api/mock-exams/active')).body.data).toBeNull();
  });

  it('shows only the device output for a wrong-mode command in an exam', async () => {
    const id = (await post('/api/mock-exams', { questionCount: 10, labCount: 1 })).body.data.id;
    const state = await reachLab(id);
    const reply = await type(state.current.labSessionId, 0, ['en', 'conf t', 'show vlan brief']);
    expect(reply.body.data.entries[2].output).toContain('Invalid input');
    expect(reply.body.data.entries[2].output).not.toContain('Hint');
    await post(`/api/mock-exams/${id}/submit`);
  });

  it('runs theory and labs in one attempt, locks forward and grades partial work', async () => {
    const id = (await post('/api/mock-exams', { questionCount: 10, labCount: 2 })).body.data.id;
    const state = await reachLab(id);
    const sessionId = state.current.labSessionId;
    const lab = (await request(app).get(`/api/labs/sessions/${sessionId}`)).body.data;
    const visible = JSON.stringify([state, lab]);
    for (const secret of ['objectives', 'solution', 'verification', 'weight', 'provenance', 'one VLAN over', 'Imported lab text', 'lab-0', 'lab-1', 'lab-2', 'lab-3', 'lab-4', 'lab-5', 'question-image']) expect(visible).not.toContain(secret);
    expect(lab).toMatchObject({ mode: 'MOCK', externalId: null, hintTasks: [], review: null });

    // Later labs, coaching and the practice area stay closed.
    const later = (await rowsOf(id)).filter((row) => row.labSession && row.position > state.currentPosition)[0]!;
    expect((await request(app).get(`/api/labs/sessions/${later.labSession!.id}`)).status).toBe(403);
    expect((await type(later.labSession!.id, 0, ['en'])).status).toBe(403);
    for (const action of ['check', 'reset', 'submit']) expect((await post(`/api/labs/sessions/${sessionId}/${action}`)).status).toBe(403);
    expect((await post(`/api/labs/sessions/${sessionId}/hint`, { task: '1' })).status).toBe(403);
    expect((await post('/api/labs/lab-5/sessions')).body.error.code).toBe('MOCK_IN_PROGRESS');
    expect((await request(app).get('/api/labs/lab-5/history')).status).toBe(409);
    expect((await request(app).put(`/api/mock-exams/${id}/questions/${state.currentPosition}/answer`).send({ selectedOptionLabels: ['A'] })).status).toBe(422);

    // The bank hides the imported page of every lab, whether or not it is part of this exam.
    for (const question of await (await db()).question.findMany({ where: { externalId: { startsWith: 'lab-' } } })) {
      const bank = (await request(app).get(`/api/questions/${question.id}`)).body.data;
      expect(bank).toMatchObject({ lockedByActiveAttempt: true, rawOptions: null, images: { question: null, answer: null, picture: null } });
      expect((await request(app).get(`/api/questions/${question.id}/images/picture`)).status).toBe(403);
    }

    expect((await type(sessionId, 0, PARTIAL)).status).toBe(200);
    const deadline = state.deadlineAt;
    const reloaded = (await request(app).get(`/api/mock-exams/${id}`)).body.data;
    expect(reloaded).toMatchObject({ currentPosition: state.currentPosition, deadlineAt: deadline });
    expect(reloaded.current.answered).toBe(true);

    // Double Next: one advance, one grading, no result revealed.
    const moves = await Promise.all([1, 2].map(() => post(`/api/mock-exams/${id}/advance`, { fromPosition: state.currentPosition })));
    for (const move of moves) { expect(move.body.data.currentPosition).toBe(state.currentPosition + 1); expect(JSON.stringify(move.body.data)).not.toContain('fraction'); }
    expect((await request(app).get(`/api/labs/sessions/${sessionId}`)).status).toBe(403);
    expect((await type(sessionId, 1, ['en'])).status).toBe(403);
    const locked = (await rowsOf(id)).find((row) => row.labSession?.id === sessionId)!;
    expect(locked.labSession).toMatchObject({ status: 'COMPLETED', fraction: 0.6 });

    const [done, twin] = await Promise.all([post(`/api/mock-exams/${id}/submit`), post(`/api/mock-exams/${id}/submit`)]);
    expect(done.body.data).toMatchObject({ status: 'COMPLETED', correctAnswers: 0, missedAnswers: 10, earnedPoints: 0.6, percentage: 6, score: 60 });
    expect(twin.body.data.earnedPoints).toBe(0.6);
    const item = done.body.data.questions.find((question: { labSessionId: string }) => question.labSessionId === sessionId);
    expect(item).toMatchObject({ earned: 0.6, isCorrect: false, lab: { title: 'Example: one VLAN over a trunk', fraction: 0.6 } });
    expect(item.lab.objectives).toHaveLength(5);
    expect(done.body.data.domainResults.reduce((sum: number, result: { earned: number }) => sum + result.earned, 0)).toBeCloseTo(0.6);
    const review = (await request(app).get(`/api/labs/sessions/${sessionId}`)).body.data.review;
    expect(review.solution[0].device).toBe('Left');

    const history = (await request(app).get('/api/exams')).body.data.find((attempt: { id: string }) => attempt.id === id);
    expect(history).toMatchObject({ labCount: 2, earnedPoints: 0.6, percentage: 6 });
  });

  it('withholds earlier lab results while another mock with labs runs', async () => {
    const earlier = (await post('/api/mock-exams', { questionCount: 10, labCount: 2 })).body.data.id;
    await post(`/api/mock-exams/${earlier}/submit`);
    const labsOf = async (url: string) => (await request(app).get(url)).body.data.questions.flatMap((question: { lab?: unknown }) => question.lab ?? []);
    const live = (await post('/api/mock-exams', { questionCount: 10, labCount: 1 })).body.data.id;
    for (const url of [`/api/mock-exams/${earlier}`, `/api/exams/${earlier}`]) for (const lab of await labsOf(url)) expect(lab).toMatchObject({ withheld: true, objectives: [] });
    await post(`/api/mock-exams/${live}/submit`);
    for (const lab of await labsOf(`/api/mock-exams/${earlier}`)) expect(lab.objectives).toHaveLength(5);
  });

  it('gives a complete lab one full point and an untouched one zero', async () => {
    const id = (await post('/api/mock-exams', { questionCount: 10, labCount: 2 })).body.data.id;
    const state = await reachLab(id);
    await type(state.current.labSessionId, 0, SOLUTION);
    const result = (await post(`/api/mock-exams/${id}/submit`)).body.data;
    expect(result).toMatchObject({ correctAnswers: 1, missedAnswers: 9, earnedPoints: 1, percentage: 10 });
    expect(result.questions.filter((question: { questionType: string }) => question.questionType === 'LAB').map((question: { earned: number }) => question.earned).sort()).toEqual([0, 1]);
  });

  it('expires inside a lab: grades the last accepted state and refuses late commands', async () => {
    const id = (await post('/api/mock-exams', { questionCount: 10, labCount: 2 })).body.data.id;
    const sessionId = (await reachLab(id)).current.labSessionId;
    await type(sessionId, 0, PARTIAL);
    const deadlineAt = new Date(Date.now() - 1000);
    await (await db()).examAttempt.update({ where: { id }, data: { deadlineAt } });
    const late = await type(sessionId, 1, SOLUTION.slice(1));
    expect(late.status).toBe(409);
    const { finalizeExpiredAttempts } = await import('../src/services/mock/mockExamService');
    await Promise.all([finalizeExpiredAttempts(), finalizeExpiredAttempts()]);
    const result = (await request(app).get(`/api/mock-exams/${id}`)).body.data;
    expect(result).toMatchObject({ status: 'COMPLETED', autoSubmitted: true, earnedPoints: 0.6 });
    const session = await (await db()).labSession.findUniqueOrThrow({ where: { id: sessionId } });
    expect(session.completedAt!.getTime()).toBe(deadlineAt.getTime());
  });

  it('orders a command racing with Next either before the grade or not at all', async () => {
    const id = (await post('/api/mock-exams', { questionCount: 10, labCount: 2 })).body.data.id;
    const state = await reachLab(id);
    const sessionId = state.current.labSessionId;
    const [command] = await Promise.all([type(sessionId, 0, SOLUTION), post(`/api/mock-exams/${id}/advance`, { fromPosition: state.currentPosition })]);
    const session = await (await db()).labSession.findUniqueOrThrow({ where: { id: sessionId }, include: { commands: true } });
    expect(session.status).toBe('COMPLETED');
    expect(session.fraction).toBe(command.status === 200 ? 1 : 0);
    expect(session.commands).toHaveLength(command.status === 200 ? SOLUTION.length : 0);
    await post(`/api/mock-exams/${id}/submit`);
  });

  it('reads attempts stored before labs existed unchanged', async () => {
    const prisma = await db();
    const old = await prisma.examAttempt.create({ data: { mode: 'MOCK', status: 'COMPLETED', totalQuestions: 2, randomizeQuestions: true, randomizeAnswers: true, correctAnswers: 1, missedAnswers: 1, percentage: 50, score: 500, passed: false, completedAt: new Date(), domainResults: [{ domain: 'IP_SERVICES', label: 'IP Services', total: 2, correct: 1, answered: 2, percentage: 50 }] } });
    const data = (await request(app).get(`/api/mock-exams/${old.id}`)).body.data;
    expect(data).toMatchObject({ labCount: 0, earnedPoints: 1, percentage: 50, score: 500, domainResults: [{ correct: 1, percentage: 50 }] });
  });
});
