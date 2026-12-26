import { randomUUID } from 'crypto';
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { hasTestDatabase, importSyntheticArchive, resetDatabase } from './support/db';
import { definitionDirectory, PARTIAL, SOLUTION, syntheticLab } from './support/labFixture';

describe.skipIf(!hasTestDatabase)('interactive labs (database)', () => {
  let app: Parameters<typeof request>[0];
  let labQuestions: string[];
  const db = async () => (await import('../src/config/prisma')).prisma;
  const load = async (directory: string, dryRun = false) => (await import('../src/labs/loader')).loadLabs(directory, { dryRun });
  const start = async (id = labQuestions[0]!, body: object = { fresh: true }) => (await request(app).post(`/api/labs/${id}/sessions`).send(body)).body.data;
  const run = (session: { id: string }, revision: number, device: string, lines: string[], requestId: string = randomUUID()) => request(app).post(`/api/labs/sessions/${session.id}/commands`).send({ requestId, revision, device, lines });

  beforeAll(async () => {
    await resetDatabase();
    app = (await import('../src/app')).createApp();
    await importSyntheticArchive(app);
    labQuestions = (await (await db()).question.findMany({ where: { questionType: 'LAB' }, orderBy: { externalId: 'asc' } })).map((question) => question.externalId!);
    expect(labQuestions.length).toBeGreaterThan(0);
  });

  it('loads definitions idempotently, after a dry run, without touching question rows', async () => {
    const prisma = await db();
    const rows = () => prisma.question.findMany({ orderBy: { id: 'asc' }, include: { options: true } });
    const before = JSON.stringify(await rows());
    expect((await request(app).get('/api/labs')).body.data[0]).toMatchObject({ ready: false, unavailableReason: expect.stringContaining('No interactive scenario') });
    const directory = definitionDirectory(...labQuestions.map((id) => syntheticLab(id)), syntheticLab('example-vlan-trunk'));
    expect(await load(directory, true)).toMatchObject({ created: { length: labQuestions.length + 1 }, withoutQuestion: ['example-vlan-trunk'] });
    expect(await prisma.labDefinition.count()).toBe(0);
    await load(directory);
    const stored = JSON.stringify(await prisma.labDefinition.findMany({ orderBy: { externalId: 'asc' } }));
    const again = await load(directory);
    expect(again).toMatchObject({ created: [], updated: [], questionsWithoutLab: [] });
    expect(again.unchanged).toHaveLength(labQuestions.length + 1);
    expect(JSON.stringify(await prisma.labDefinition.findMany({ orderBy: { externalId: 'asc' } }))).toBe(stored);
    expect(JSON.stringify(await rows())).toBe(before);
    const lab = await prisma.labDefinition.findUniqueOrThrow({ where: { externalId: labQuestions[0] }, include: { question: true } });
    expect(lab.question!.externalId).toBe(labQuestions[0]);
  });

  it('exports definitions that load back unchanged', async () => {
    const { exportLabs } = await import('../src/labs/loader');
    const directory = definitionDirectory();
    expect(await exportLabs(directory)).toBe(labQuestions.length + 1);
    expect(JSON.parse(fs.readFileSync(path.join(directory, `${labQuestions[0]}.json`), 'utf8'))).toEqual(syntheticLab(labQuestions[0]));
    expect(await load(directory)).toMatchObject({ created: [], updated: [] });
  });

  it('keeps unverified labs visible but unavailable', async () => {
    const broken = syntheticLab('example-broken', { solution: [{ device: 'Left', commands: ['enable'] }] });
    expect((await load(definitionDirectory(broken))).notReady).toHaveLength(1);
    const row = (await request(app).get('/api/labs')).body.data.find((lab: { id: string }) => lab.id === 'example-broken');
    expect(row).toMatchObject({ ready: false, unavailableReason: 'The reference solution does not verify' });
    const refused = await request(app).post('/api/labs/example-broken/sessions').send({});
    expect(refused.body.error.code).toBe('LAB_NOT_READY');
  });

  it('explains a wrong-mode command in practice', async () => {
    const session = await start();
    const reply = await run(session, 0, 'Left', ['en', 'conf t', 'show vlan brief']);
    expect(reply.body.data.entries[2].output).toMatch(/Invalid input[\s\S]*Hint: [\s\S]*"do show vlan brief"/);
  });

  it('runs a practice lab end to end and never sends the rubric or solution before submission', async () => {
    const session = await start();
    const text = JSON.stringify(session);
    for (const secret of ['objectives', 'solution', 'verification', 'provenance', 'equals', 'weight', 'Names are case-sensitive']) expect(text).not.toContain(secret);
    expect(session.consoles.map((item: { id: string }) => item.id)).toEqual(['Left', 'Right', 'Alice', 'Bob']);
    const first = await run(session, 0, 'Left', SOLUTION.slice(0, 4));
    expect(first.status).toBe(200);
    expect(first.body.data.entries).toHaveLength(4);
    expect(first.body.data.consoles[0].prompt).toBe('Left(config-vlan)#');
    const refreshed = (await request(app).get(`/api/labs/sessions/${session.id}`)).body.data;
    expect(refreshed).toMatchObject({ revision: 1, changed: true });
    expect(refreshed.history).toHaveLength(4);
    await run(session, 1, 'Left', SOLUTION.slice(4));
    const check = (await request(app).post(`/api/labs/sessions/${session.id}/check`)).body.data;
    expect(check.fraction).toBe(1);
    const review = (await request(app).post(`/api/labs/sessions/${session.id}/submit`)).body.data.review;
    expect(review).toMatchObject({ fraction: 1, solution: [{ device: 'Left' }] });
    expect((await run(session, 3, 'Left', ['show vlan'])).status).toBe(409);
    expect((await request(app).post(`/api/labs/sessions/${session.id}/submit`)).body.data.review.fraction).toBe(1);
    const row = (await request(app).get('/api/labs')).body.data.find((lab: { id: string }) => lab.id === labQuestions[0]);
    expect(row).toMatchObject({ attempts: 1, bestFraction: 1, status: 'COMPLETED' });
  });

  it('applies a retried request once and refuses stale tabs', async () => {
    const session = await start();
    const requestId = randomUUID();
    const [a, b] = await Promise.all([run(session, 0, 'Left', ['en', 'conf t'], requestId), run(session, 0, 'Left', ['en', 'conf t'], requestId)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(a.body.data.entries).toEqual(b.body.data.entries);
    const [c, d] = await Promise.all([run(session, 1, 'Left', ['vlan 30']), run(session, 1, 'Left', ['vlan 40'])]);
    expect([c.status, d.status].sort()).toEqual([200, 409]);
    expect((c.status === 409 ? c : d).body.error.code).toBe('STALE_SESSION');
    const state = (await request(app).get(`/api/labs/sessions/${session.id}`)).body.data;
    expect(state.history.map((entry: { sequence: number }) => entry.sequence)).toEqual([1, 2, 3]);
  });

  it('rejects client-supplied results and unknown devices', async () => {
    const session = await start();
    const smuggled = await request(app).post(`/api/labs/sessions/${session.id}/commands`).send({ requestId: randomUUID(), revision: 0, device: 'Left', lines: ['en'], fraction: 1, state: {} });
    expect(smuggled.status).toBe(422);
    expect((await run(session, 0, 'Nowhere', ['en'])).status).toBeGreaterThanOrEqual(400);
    const readOnly = await run(session, 0, 'Right', ['en', 'conf t']);
    expect(readOnly.body.data.entries[1].output).toContain('read-only');
  });

  it('starts every retry clean, resets on request and keeps earlier results', async () => {
    const session = await start();
    await run(session, 0, 'Left', PARTIAL);
    const reset = (await request(app).post(`/api/labs/sessions/${session.id}/reset`)).body.data;
    expect(reset).toMatchObject({ history: [], changed: false });
    expect((await run(session, reset.revision, 'Left', ['en', 'show vlan'])).body.data.entries[1].output).not.toContain('Research');
    await run(session, reset.revision + 1, 'Left', PARTIAL.slice(1));
    expect((await request(app).post(`/api/labs/sessions/${session.id}/submit`)).body.data.review.fraction).toBe(0.6);
    const next = await start();
    expect(next.id).not.toBe(session.id);
    expect(next.history).toEqual([]);
    const history = (await request(app).get(`/api/labs/${labQuestions[0]}/history`)).body.data;
    expect(history.some((item: { id: string; fraction: number }) => item.id === session.id && item.fraction === 0.6)).toBe(true);
  });

  it('resumes the running session unless a fresh one is requested', async () => {
    const session = await start();
    await run(session, 0, 'Left', ['en']);
    expect((await start(labQuestions[0]!, {})).id).toBe(session.id);
    const twins = await Promise.all([start(labQuestions[0]!, {}), start(labQuestions[0]!, {})]);
    expect(new Set(twins.map((item) => item.id)).size).toBe(1);
  });

  it('gives hints in practice and helps without storing anything', async () => {
    const session = await start();
    expect(session.hintTasks).toEqual(['1']);
    expect((await request(app).post(`/api/labs/sessions/${session.id}/hint`).send({ task: '1' })).body.data.hints).toEqual(['Names are case-sensitive.']);
    const help = await request(app).post(`/api/labs/sessions/${session.id}/assist`).send({ device: 'Left', line: 'en', kind: 'complete' });
    expect(help.body.data.line).toBe('enable ');
    expect((await request(app).get(`/api/labs/sessions/${session.id}`)).body.data).toMatchObject({ revision: 0, history: [] });
  });

  it('closes a timed practice lab at its server deadline', async () => {
    const session = await start(labQuestions[0]!, { fresh: true, timeLimitMinutes: 5 });
    await run(session, 0, 'Left', PARTIAL);
    await (await db()).labSession.update({ where: { id: session.id }, data: { deadlineAt: new Date(Date.now() - 1000) } });
    expect((await run(session, 1, 'Left', ['show vlan'])).status).toBe(409);
    expect((await request(app).get(`/api/labs/sessions/${session.id}`)).body.data).toMatchObject({ status: 'COMPLETED', review: { fraction: 0.6 } });
  });

  it('keeps a historical review when the definition changes', async () => {
    const session = await start();
    await run(session, 0, 'Left', PARTIAL);
    await request(app).post(`/api/labs/sessions/${session.id}/submit`);
    const changed = syntheticLab(labQuestions[0], { version: 2, title: 'A changed scenario' });
    expect(await load(definitionDirectory(changed))).toMatchObject({ updated: [labQuestions[0]] });
    const review = (await request(app).get(`/api/labs/sessions/${session.id}`)).body.data.review;
    expect(review).toMatchObject({ definitionVersion: 1, title: 'Example: one VLAN over a trunk', fraction: 0.6 });
  });
});
