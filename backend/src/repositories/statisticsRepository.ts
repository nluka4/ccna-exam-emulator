import { prisma } from '../config/prisma';

export const statisticsRepository = {
<<<<<<< HEAD
  getCompletedAttempts: () =>
    prisma.examAttempt.findMany({
=======
  listCompletedChronological() {
    return prisma.examAttempt.findMany({
>>>>>>> origin/main
      where: { status: 'COMPLETED' },
      orderBy: { completedAt: 'asc' },
      select: {
        id: true,
        completedAt: true,
        totalQuestions: true,
        correctAnswers: true,
        missedAnswers: true,
        percentage: true,
        score: true,
        passed: true,
      },
<<<<<<< HEAD
    }),
};
=======
    });
  },
};
>>>>>>> origin/main
