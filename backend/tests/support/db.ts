export const hasTestDatabase = Boolean(process.env.TEST_DATABASE_URL);

/** Removes all rows so each database suite starts from an empty bank. */
export async function resetDatabase() {
  const { prisma } = await import('../../src/config/prisma');
  await prisma.$executeRawUnsafe('TRUNCATE "LabCommand", "LabSession", "LabDefinition", "ExamAttemptQuestion", "ExamAttempt", "QuestionOption", "Question", "Topic", "ImportBatch" RESTART IDENTITY CASCADE');
}

/** Imports the synthetic two-exam archive through the public API. */
export async function importSyntheticArchive(app: Parameters<typeof import('supertest')>[0]) {
  const request = (await import('supertest')).default;
  const { buildZip, syntheticArchiveFiles } = await import('./archiveFixture');
  const zip = await buildZip(syntheticArchiveFiles());
  const preview = await request(app).post('/api/import/archive').attach('file', zip, 'converted.zip');
  if (preview.status !== 201) throw new Error(`preview failed: ${JSON.stringify(preview.body)}`);
  const commit = await request(app).post(`/api/import/archive/${preview.body.data.token}/commit`);
  if (commit.status !== 201) throw new Error(`commit failed: ${JSON.stringify(commit.body)}`);
  return commit.body.data;
}
