import { prisma } from '../../config/prisma';
import { labRepository, StoredLabSession } from '../../repositories/labRepository';
import { LabDefinition } from '../../labs/definition';
import { buildState, complete, execute, help, isSecretPrompt, promptOf } from '../../labs/engine/engine';
import { LabState } from '../../labs/engine/types';
import { gradeLab } from '../../labs/grade';
import { AppError, NotFoundError, ValidationError } from '../../types/api';
import { CCNA_DOMAIN_LABELS } from '../../utils/ccnaDomains';
import { asJson, closeSession, definitionOf, gradeOf, lockAttempt, lockSession, stateOf } from './labSessionStore';

const MAX_COMMANDS = 3000;
const HISTORY_SENT = 600;

function publicLab(definition: LabDefinition, title = definition.title) {
  const labelled = definition.topology.labels === 'all';
  const kinds = new Map(definition.network.devices.map((device) => [device.id, device]));
  return {
    title, intro: definition.intro, tasks: definition.tasks, closing: definition.closing, rules: definition.rules, tables: definition.tables, estimatedMinutes: definition.estimatedMinutes,
    topology: {
      width: definition.topology.width, height: definition.topology.height, areas: definition.topology.areas, decorations: definition.topology.decorations,
      nodes: definition.topology.nodes.map((node) => { const device = kinds.get(node.id)!; return { id: node.id, x: node.x, y: node.y, label: node.label ?? node.id, note: node.note ?? null, icon: node.icon ?? device.kind, access: device.access }; }),
      links: definition.network.links.map(([from, to]) => { const [a = '', aPort = ''] = from.split(':'); const [b = '', bPort = ''] = to.split(':'); const ios = (id: string) => ['router', 'switch'].includes(kinds.get(id)!.kind) && kinds.get(id)!.access !== 'none'; return { a, b, aPort: labelled && ios(a) ? aPort : null, bPort: labelled && ios(b) ? bPort : null }; }),
    },
  };
}

function consoles(definition: LabDefinition, state: LabState) {
  return definition.network.devices.filter((device) => device.access !== 'none').map((device) => { const live = state.devices[device.id]!; return { id: device.id, label: definition.topology.nodes.find((node) => node.id === device.id)?.label ?? device.id, kind: device.kind, access: device.access, prompt: promptOf(live), secret: isSecretPrompt(live) }; });
}

function review(session: StoredLabSession) {
  const definition = definitionOf(session);
  const grade = gradeOf(session);
  if (!grade) return null;
  const opened = session.openedAt ?? session.startedAt;
  return {
    sessionId: session.id, externalId: session.externalId, title: definition.title, definitionVersion: session.definitionVersion, fraction: session.fraction ?? 0, grade,
    tasks: definition.tasks, solution: definition.solution, verification: definition.verification, hintsUsed: session.hintsUsed,
    timeSeconds: session.completedAt && (session.openedAt || session.mode === 'PRACTICE') ? Math.max(0, Math.round((session.completedAt.getTime() - opened.getTime()) / 1000)) : 0,
  };
}

function entries(commands: StoredLabSession['commands']) {
  return commands.slice(-HISTORY_SENT).map(({ sequence, device, prompt, input, output, clear }) => ({ sequence, device, prompt, input, output, clear }));
}

function toDto(session: StoredLabSession) {
  const definition = definitionOf(session);
  const completed = session.status === 'COMPLETED';
  return {
    id: session.id, externalId: session.mode === 'PRACTICE' || completed ? session.externalId : null, mode: session.mode, status: session.status, revision: session.revision, changed: session.changed,
    startedAt: session.startedAt, completedAt: session.completedAt, deadlineAt: session.deadlineAt, serverNow: new Date().toISOString(),
    // During an exam the descriptive title would name the technology being tested.
    lab: publicLab(definition, session.mode === 'MOCK' && !completed ? 'Interactive lab' : definition.title), consoles: completed ? [] : consoles(definition, stateOf(session)), history: entries(session.commands),
    // Hints exist only in practice, and only as a count until one is requested.
    hintTasks: session.mode === 'PRACTICE' && !completed ? definition.tasks.filter((task) => definition.objectives.some((objective) => objective.task === task.id && objective.hint)).map((task) => task.id) : [],
    review: completed ? review(session) : null,
  };
}

/** A mock lab is reachable only while it is the current question, and again once the exam is over. */
async function assertAccess(session: StoredLabSession): Promise<void> {
  if (session.mode !== 'MOCK') return assertNoLiveMock();
  const attempt = session.attemptQuestion?.attempt;
  if (!attempt || !session.attemptQuestion) throw new NotFoundError('This lab does not belong to an exam');
  if (attempt.status === 'COMPLETED') return;
  if (attempt.currentPosition !== session.attemptQuestion.position) throw new AppError('LAB_LOCKED', 'This lab is not the current question of the exam', 403);
  if (session.status === 'COMPLETED') throw new AppError('LAB_LOCKED', 'This lab has been closed', 403);
}

async function load(id: string): Promise<StoredLabSession> {
  const session = await labRepository.findSession(id);
  if (!session) throw new NotFoundError('Lab session was not found');
  const attempt = session.attemptQuestion?.attempt;
  if (session.mode === 'PRACTICE' && session.status === 'IN_PROGRESS' && session.deadlineAt && session.deadlineAt <= new Date()) {
    await prisma.$transaction((tx) => closeSession(tx, id, session.deadlineAt!));
    return (await labRepository.findSession(id))!;
  }
  if (attempt && attempt.status === 'IN_PROGRESS' && attempt.deadlineAt && attempt.deadlineAt <= new Date()) {
    const { finalizeAttempt } = await import('../examService');
    await finalizeAttempt(session.attemptQuestion!.attemptId);
    return (await labRepository.findSession(id))!;
  }
  return session;
}

/** Practice labs come with coaching and solutions, so they pause while a mock with labs is running. */
async function assertNoLiveMock(): Promise<void> {
  if (await labRepository.liveMockWithLabs(new Date())) throw new AppError('MOCK_IN_PROGRESS', 'Practice labs are paused until the running mock exam ends', 409);
}

const practiceOnly = (session: StoredLabSession) => { if (session.mode !== 'PRACTICE') throw new AppError('NOT_IN_MOCK', 'This is not available during a mock exam', 403); };
const open = (session: StoredLabSession) => { if (session.status !== 'IN_PROGRESS') throw new AppError('LAB_COMPLETED', 'This lab has ended', 409); };

export const labService = {
  async catalog() {
    const [questions, definitions, sessions] = await Promise.all([labRepository.findLabQuestions(), labRepository.findDefinitions(), labRepository.sessionSummaries()]);
    const byId = new Map(definitions.map((lab) => [lab.externalId, lab]));
    const seen = new Set<string>();
    const rows = questions.map((question) => {
      const id = question.externalId ?? question.id;
      seen.add(id);
      return { id, question, lab: byId.get(id) ?? null };
    });
    for (const lab of definitions) if (!seen.has(lab.externalId)) rows.push({ id: lab.externalId, question: null as never, lab });
    return rows.map(({ id, question, lab }) => {
      const mine = sessions.filter((session) => session.externalId === id);
      const done = mine.filter((session) => session.status === 'COMPLETED');
      const content = lab?.content as unknown as LabDefinition | undefined;
      const ready = Boolean(lab?.verifiedAt && !lab.unavailableReason);
      const domain = lab?.domain ?? question?.domain ?? null;
      const latest = done[done.length - 1];
      return {
        id, exam: question?.sourceExam ?? null, number: question?.sourceQuestionNumber ?? null, title: lab?.title ?? 'Lab without a scenario', domain, domainLabel: domain ? CCNA_DOMAIN_LABELS[domain] : null, tags: lab?.tags ?? [],
        topic: question?.topic ?? null, estimatedMinutes: content?.estimatedMinutes ?? null, taskCount: content?.tasks.length ?? 0, deviceCount: content?.network.devices.length ?? 0,
        ready, unavailableReason: ready ? null : lab?.unavailableReason ?? 'No interactive scenario has been loaded for this lab yet',
        attempts: done.length, bestFraction: done.length ? Math.max(...done.map((session) => session.fraction ?? 0)) : null, latestFraction: latest?.fraction ?? null, latestSessionId: latest?.id ?? null,
        timeSeconds: done.reduce((sum, session) => sum + (session.completedAt ? Math.round((session.completedAt.getTime() - session.startedAt.getTime()) / 1000) : 0), 0),
        activeSessionId: mine.find((session) => session.status === 'IN_PROGRESS')?.id ?? null,
        status: mine.some((session) => session.status === 'IN_PROGRESS') ? 'IN_PROGRESS' : done.some((session) => session.fraction === 1) ? 'COMPLETED' : done.length ? 'MISSED' : 'NEW',
      };
    });
  },

  async history(externalId: string) {
    await assertNoLiveMock();
    const sessions = await prisma.labSession.findMany({ where: { externalId, mode: 'PRACTICE', status: 'COMPLETED' }, orderBy: { completedAt: 'desc' }, take: 50, select: { id: true, fraction: true, startedAt: true, completedAt: true, hintsUsed: true, definitionVersion: true } });
    return sessions.map((session) => ({ ...session, timeSeconds: Math.round((session.completedAt!.getTime() - session.startedAt.getTime()) / 1000) }));
  },

  async start(externalId: string, options: { fresh?: boolean; timeLimitMinutes?: number }) {
    await assertNoLiveMock();
    const lab = await labRepository.findDefinition(externalId);
    if (!lab) throw new NotFoundError('This lab has no interactive scenario');
    if (!lab.verifiedAt || lab.unavailableReason) throw new AppError('LAB_NOT_READY', lab.unavailableReason ?? 'This lab is not ready', 409);
    const definition = lab.content as unknown as LabDefinition;
    const id = await prisma.$transaction(async (tx) => {
      // Serializes double clicks on Start for the same lab.
      await tx.$queryRaw`SELECT "id" FROM "LabDefinition" WHERE "id" = ${lab.id}::uuid FOR UPDATE`;
      const running = await tx.labSession.findMany({ where: { externalId, mode: 'PRACTICE', status: 'IN_PROGRESS' }, select: { id: true, changed: true }, orderBy: { startedAt: 'desc' } });
      if (running[0] && !options.fresh) return running[0].id;
      for (const session of running) { if (session.changed) await closeSession(tx, session.id, new Date()); else await tx.labSession.delete({ where: { id: session.id } }); }
      const now = new Date();
      const created = await tx.labSession.create({ data: { labId: lab.id, externalId, definitionVersion: lab.version, definition: asJson(definition), state: asJson(buildState(definition.network)), startedAt: now, openedAt: now, deadlineAt: options.timeLimitMinutes ? new Date(now.getTime() + options.timeLimitMinutes * 60_000) : null }, select: { id: true } });
      return created.id;
    }, { timeout: 20_000 });
    return labService.get(id);
  },

  async get(id: string) {
    const session = await load(id);
    await assertAccess(session);
    if (!session.openedAt && session.status === 'IN_PROGRESS') { await prisma.labSession.updateMany({ where: { id, openedAt: null }, data: { openedAt: new Date() } }); }
    return toDto(session);
  },

  /** Types lines into one console, in order. The caller must have seen the latest revision. */
  async run(id: string, input: { requestId: string; revision: number; device: string; lines: string[] }) {
    const first = await load(id);
    await assertAccess(first);
    return prisma.$transaction(async (tx) => {
      if (first.attemptQuestion) await lockAttempt(tx, first.attemptQuestion.attemptId);
      await lockSession(tx, id);
      const session = await tx.labSession.findUniqueOrThrow({ where: { id }, include: { attemptQuestion: { include: { attempt: true } } } });
      const definition = definitionOf(session);
      const state = stateOf(session);
      const repeated = await tx.labCommand.findMany({ where: { sessionId: id, requestId: input.requestId }, orderBy: { sequence: 'asc' } });
      const answer = (list: typeof repeated, revision: number) => ({ revision, entries: list.map(({ sequence, device, prompt, input: text, output, clear }) => ({ sequence, device, prompt, input: text, output, clear })), consoles: consoles(definition, state), changed: state.changed });
      if (repeated.length > 0) return answer(repeated, session.revision);
      if (session.status !== 'IN_PROGRESS') throw new AppError('LAB_COMPLETED', 'This lab has ended', 409);
      const attempt = session.attemptQuestion?.attempt;
      if (attempt && (attempt.status !== 'IN_PROGRESS' || attempt.currentPosition !== session.attemptQuestion!.position || (attempt.deadlineAt && attempt.deadlineAt <= new Date()))) throw new AppError('LAB_LOCKED', 'This lab is closed', 409);
      if (session.deadlineAt && session.deadlineAt <= new Date()) throw new AppError('LAB_COMPLETED', 'The time for this lab has run out', 409);
      if (input.revision !== session.revision) throw new AppError('STALE_SESSION', 'This lab changed in another tab. The latest state has been loaded.', 409, { revision: session.revision });
      const device = state.devices[input.device];
      if (!device || device.access === 'none') throw new ValidationError('You do not have console access to this device');
      const last = await tx.labCommand.findFirst({ where: { sessionId: id }, orderBy: { sequence: 'desc' }, select: { sequence: true } });
      let sequence = last?.sequence ?? 0;
      if (sequence + input.lines.length > MAX_COMMANDS) throw new AppError('LAB_LIMIT', 'This lab has reached its command limit. Submit it or start a new one.', 409);
      const rows = input.lines.map((line) => {
        const prompt = promptOf(device);
        const secret = isSecretPrompt(device);
        const result = execute(state, input.device, line);
        sequence += 1;
        // Exams show exactly what the device would print; practice also explains a wrong mode.
        const output = result.hint && !attempt ? `${result.output}\nHint: ${result.hint.replace(/\. (?=\S)/g, ".\n      ")}` : result.output;
        return { sessionId: id, sequence, requestId: input.requestId, device: input.device, prompt, input: secret ? '' : line.replace(/[\u0000-\u001f\u007f]/g, (character) => (character === '\u001a' ? '^Z' : '')).slice(0, 500), output: output.slice(0, 60_000), accepted: result.accepted, clear: result.clear ?? false };
      });
      await tx.labCommand.createMany({ data: rows });
      const revision = session.revision + 1;
      await tx.labSession.update({ where: { id }, data: { state: asJson(state), revision, changed: state.changed } });
      return answer(rows.map((row) => ({ ...row, id: '', createdAt: new Date() })), revision);
    }, { timeout: 20_000 });
  },

  /** Context help and Tab completion: read-only, never stored. */
  async assist(id: string, input: { device: string; line: string; kind: 'help' | 'complete' }) {
    const session = await load(id);
    await assertAccess(session);
    open(session);
    const state = stateOf(session);
    return input.kind === 'help' ? { text: help(state, input.device, input.line) } : { line: complete(state, input.device, input.line) };
  },

  async check(id: string) {
    const session = await load(id);
    practiceOnly(session);
    await assertNoLiveMock();
    open(session);
    return gradeLab(definitionOf(session), stateOf(session));
  },

  async hint(id: string, task: string) {
    const session = await load(id);
    practiceOnly(session);
    await assertNoLiveMock();
    open(session);
    const hints = definitionOf(session).objectives.filter((objective) => objective.task === task && objective.hint).map((objective) => objective.hint!);
    if (hints.length === 0) throw new NotFoundError('There is no hint for this task');
    await prisma.labSession.update({ where: { id }, data: { hintsUsed: { increment: 1 } } });
    return { task, hints: [...new Set(hints)] };
  },

  async reset(id: string) {
    const session = await load(id);
    practiceOnly(session);
    await assertNoLiveMock();
    open(session);
    await prisma.$transaction(async (tx) => {
      await lockSession(tx, id);
      await tx.labCommand.deleteMany({ where: { sessionId: id } });
      await tx.labSession.updateMany({ where: { id, status: 'IN_PROGRESS' }, data: { state: asJson(buildState(definitionOf(session).network)), changed: false, revision: { increment: 1 } } });
    });
    return labService.get(id);
  },

  async submit(id: string) {
    const session = await load(id);
    practiceOnly(session);
    await assertNoLiveMock();
    if (session.status === 'IN_PROGRESS') await prisma.$transaction((tx) => closeSession(tx, id, new Date()), { timeout: 20_000 });
    return labService.get(id);
  },
};

/** Closes timed practice labs whose limit passed while nobody was looking. */
export async function finalizeExpiredLabs(now = new Date()): Promise<void> {
  const expired = await prisma.labSession.findMany({ where: { mode: 'PRACTICE', status: 'IN_PROGRESS', deadlineAt: { lte: now } }, select: { id: true, deadlineAt: true } });
  for (const session of expired) await prisma.$transaction((tx) => closeSession(tx, session.id, session.deadlineAt!), { timeout: 20_000 });
}
