import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { hasTestDatabase, importSyntheticArchive, resetDatabase } from './support/db';

describe.skipIf(!hasTestDatabase)('mock exam availability (database)', () => {
  let app: Parameters<typeof request>[0];

  beforeAll(async () => {
    await resetDatabase();
    const { createApp } = await import('../src/app');
    app = createApp();
    await importSyntheticArchive(app);
    const { prisma } = await import('../src/config/prisma');
    const topic = await prisma.topic.create({ data: { dayNumber: 16, name: 'VLANs', slug: 'day-16-vlans', order: 16 } });
    await prisma.question.create({
      data: {
        topicId: topic.id, questionText: 'Which command creates VLAN 10?', questionType: 'SINGLE_CHOICE', explanation: 'vlan 10', domain: 'NETWORK_ACCESS',
        options: { create: [{ label: 'A', text: 'vlan 10', isCorrect: true, order: 0 }, { label: 'B', text: 'vtp 10', isCorrect: false, order: 1 }] },
      },
    });
  });

  it('counts eligible course and imported questions per domain and reports deficits', async () => {
    const response = await request(app).get('/api/mock-exams/availability').query({ questionCount: 100 });
    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data).toMatchObject({ requestedCount: 100, feasible: false, durationMinutes: 120, defaultQuestionCount: 100 });
    const byDomain = Object.fromEntries(data.domains.map((domain: { domain: string; eligible: number }) => [domain.domain, domain.eligible]));
    // Imported: a-q02 + b-q02 (NF), a-q05 (SF), b-q01 (IPS), b-q04 (AUTO); course: VLAN question (NA).
    // a-q03 (IPC) is blocked by a pending OCR review; labs, UNKNOWN and unvalidated items never count.
    expect(byDomain).toEqual({
      NETWORK_FUNDAMENTALS: 2, NETWORK_ACCESS: 1, IP_CONNECTIVITY: 0, IP_SERVICES: 1, SECURITY_FUNDAMENTALS: 1, AUTOMATION_PROGRAMMABILITY: 1,
    });
    expect(data.domains.find((domain: { domain: string }) => domain.domain === 'IP_CONNECTIVITY')).toMatchObject({ required: 25, deficit: 25 });
    expect(data.largestFeasibleCount).toBe(0);
  });

  it('updates as questions are corrected', async () => {
    const { prisma } = await import('../src/config/prisma');
    await prisma.question.update({ where: { externalId: 'exam-a-q03' }, data: { reviewResolvedAt: new Date() } });
    const response = await request(app).get('/api/mock-exams/availability').query({ questionCount: 3 });
    // 3 questions need NF 1, NA 1, IPC 1.
    expect(response.body.data).toMatchObject({ feasible: true, largestFeasibleCount: 3 });
  });

  it('validates the requested count', async () => {
    expect((await request(app).get('/api/mock-exams/availability').query({ questionCount: 0 })).status).toBe(422);
    expect((await request(app).get('/api/mock-exams/availability').query({ questionCount: 9999 })).status).toBe(422);
  });
});
