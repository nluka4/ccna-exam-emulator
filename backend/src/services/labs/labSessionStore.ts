import { Prisma } from '@prisma/client';
import { LabDefinition } from '../../labs/definition';
import { LabState } from '../../labs/engine/types';
import { gradeLab, LabGrade } from '../../labs/grade';

type Tx = Prisma.TransactionClient;
export const asJson = (value: unknown) => value as Prisma.InputJsonValue;
export const definitionOf = (session: { definition: unknown }) => session.definition as LabDefinition;
export const stateOf = (session: { state: unknown }) => session.state as LabState;
export const gradeOf = (session: { grade: unknown }) => (session.grade as LabGrade | null) ?? null;

/** Row locks, always attempt before session, so commands, Next, submit and expiry are serialized. */
export async function lockAttempt(tx: Tx, attemptId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "ExamAttempt" WHERE "id" = ${attemptId}::uuid FOR UPDATE`;
}
export async function lockSession(tx: Tx, sessionId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "LabSession" WHERE "id" = ${sessionId}::uuid FOR UPDATE`;
}

/** Grades the last accepted state exactly once; a session that is already closed keeps its grade. */
export async function closeSession(tx: Tx, sessionId: string, now: Date): Promise<{ fraction: number; changed: boolean }> {
  await lockSession(tx, sessionId);
  const session = await tx.labSession.findUniqueOrThrow({ where: { id: sessionId } });
  if (session.status === 'COMPLETED') return { fraction: session.fraction ?? 0, changed: session.changed };
  const grade = gradeLab(definitionOf(session), stateOf(session));
  await tx.labSession.update({ where: { id: sessionId }, data: { status: 'COMPLETED', completedAt: now, fraction: grade.fraction, grade: asJson(grade), revision: { increment: 1 } } });
  return { fraction: grade.fraction, changed: session.changed };
}
