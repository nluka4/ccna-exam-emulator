export const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);

/** Removes all rows so each database suite starts from an empty bank. */
export async function resetDatabase() {
  const { prisma } = await import('../../src/config/prisma');
  await prisma.$executeRawUnsafe('TRUNCATE "ExamAttemptQuestion", "ExamAttempt", "QuestionOption", "Question", "Topic", "ImportBatch" RESTART IDENTITY CASCADE');
}
