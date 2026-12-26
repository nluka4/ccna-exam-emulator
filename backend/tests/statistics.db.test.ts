import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { hasTestDatabase, resetDatabase } from './support/db';

describe.skipIf(!hasTestDatabase)('statistics (database)', () => {
  let app: Parameters<typeof request>[0];
  const get = async (url: string) => (await request(app).get(`/api/statistics/${url}`)).body.data;

  beforeAll(async () => {
    await resetDatabase();
    app = (await import('../src/app')).createApp();
    const { prisma } = await import('../src/config/prisma');
    const attempt = (mode: 'PRACTICE' | 'MOCK', day: number, totalQuestions: number, correctAnswers: number, status: 'COMPLETED' | 'IN_PROGRESS' = 'COMPLETED') => prisma.examAttempt.create({
      data: { mode, status, totalQuestions, correctAnswers, missedAnswers: totalQuestions - correctAnswers, percentage: (correctAnswers / totalQuestions) * 100, score: Math.round((correctAnswers / totalQuestions) * 1000), passed: false, completedAt: status === 'COMPLETED' ? new Date(Date.UTC(2026, 0, day)) : null },
    });
    await attempt('PRACTICE', 1, 10, 5);
    await attempt('MOCK', 2, 75, 60);
    await attempt('PRACTICE', 3, 10, 10);
    await attempt('MOCK', 4, 75, 0, 'IN_PROGRESS');
  });

  it('counts every completed exam without a filter and labels each one', async () => {
    expect(await get('overview')).toEqual({ totalExams: 3, averagePercentage: 76.67, bestScore: 1000, totalQuestionsAnswered: 95, overallAccuracy: 78.95 });
    expect((await get('history')).map((item: { mode: string }) => item.mode)).toEqual(['PRACTICE', 'MOCK', 'PRACTICE']);
  });

  it('separates mock exams from practice exams', async () => {
    expect(await get('overview?mode=MOCK')).toMatchObject({ totalExams: 1, averagePercentage: 80, bestScore: 800, totalQuestionsAnswered: 75 });
    expect(await get('overview?mode=PRACTICE')).toMatchObject({ totalExams: 2, averagePercentage: 75, bestScore: 1000, totalQuestionsAnswered: 20 });
    expect(await get('history?mode=MOCK')).toHaveLength(1);
    expect((await request(app).get('/api/statistics/history?mode=OTHER')).status).toBe(422);
  });
});
