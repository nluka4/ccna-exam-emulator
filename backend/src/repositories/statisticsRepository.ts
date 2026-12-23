import { prisma } from '../config/prisma';

export const statisticsRepository = {
  listCompletedChronological() {
    return prisma.examAttempt.findMany({
      where: { status: 'COMPLETED' },
      orderBy: { completedAt: 'asc' },
      select: {
        id: true,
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
