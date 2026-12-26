import { ExamMode } from '@prisma/client';
import { prisma } from '../config/prisma';

export const statisticsRepository = {
  listCompletedChronological(mode?: ExamMode) {
    return prisma.examAttempt.findMany({
      where: { status: 'COMPLETED', ...(mode ? { mode } : {}) },
      orderBy: { completedAt: 'asc' },
      select: {
        id: true,
        mode: true,
        completedAt: true,
        totalQuestions: true,
        correctAnswers: true,
        earnedPoints: true,
        labCount: true,
        missedAnswers: true,
        percentage: true,
        score: true,
        passed: true,
      },
    });
  },
};
