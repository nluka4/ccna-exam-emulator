import { statisticsRepository } from '../repositories/statisticsRepository';

export const statisticsService = {
  async getOverview() {
<<<<<<< HEAD
    const attempts = await statisticsRepository.getCompletedAttempts();
    if (attempts.length === 0) {
      return {
        totalExams: 0,
        averagePercentage: 0,
        bestScore: 0,
        totalQuestionsAnswered: 0,
        overallAccuracy: 0,
      };
    }

    const totalExams = attempts.length;
    const averagePercentage =
      Math.round((attempts.reduce((sum, a) => sum + (a.percentage ?? 0), 0) / totalExams) * 100) / 100;
    const bestScore = Math.max(...attempts.map((a) => a.score ?? 0));
    const totalQuestionsAnswered = attempts.reduce((sum, a) => sum + a.totalQuestions, 0);
    const totalCorrect = attempts.reduce((sum, a) => sum + a.correctAnswers, 0);
    const overallAccuracy =
      totalQuestionsAnswered > 0 ? Math.round((totalCorrect / totalQuestionsAnswered) * 10000) / 100 : 0;

    return { totalExams, averagePercentage, bestScore, totalQuestionsAnswered, overallAccuracy };
  },

  async getHistorySeries() {
    const attempts = await statisticsRepository.getCompletedAttempts();
    return attempts.map((a) => ({
      id: a.id,
      date: a.completedAt,
      totalQuestions: a.totalQuestions,
      correctAnswers: a.correctAnswers,
      missedAnswers: a.missedAnswers,
      percentage: a.percentage,
      score: a.score,
      passed: a.passed,
    }));
  },
};
=======
    const attempts = await statisticsRepository.listCompletedChronological();
    const totalExams = attempts.length;
    const totalQuestionsAnswered = attempts.reduce((sum, attempt) => sum + attempt.totalQuestions, 0);
    const totalCorrect = attempts.reduce((sum, attempt) => sum + (attempt.correctAnswers ?? 0), 0);
    const averagePercentage = totalExams === 0
      ? 0
      : Number((attempts.reduce((sum, attempt) => sum + (attempt.percentage ?? 0), 0) / totalExams).toFixed(2));
    const bestScore = attempts.reduce((best, attempt) => Math.max(best, attempt.score ?? 0), 0);
    const overallAccuracy = totalQuestionsAnswered === 0
      ? 0
      : Number(((totalCorrect / totalQuestionsAnswered) * 100).toFixed(2));

    return {
      totalExams,
      averagePercentage,
      bestScore,
      totalQuestionsAnswered,
      overallAccuracy,
    };
  },

  async getHistorySeries() {
    const attempts = await statisticsRepository.listCompletedChronological();
    return attempts.map((attempt) => ({
      id: attempt.id,
      date: attempt.completedAt,
      totalQuestions: attempt.totalQuestions,
      correctAnswers: attempt.correctAnswers ?? 0,
      missedAnswers: attempt.missedAnswers ?? 0,
      percentage: attempt.percentage ?? 0,
      score: attempt.score ?? 0,
      passed: attempt.passed ?? false,
    }));
  },
};
>>>>>>> origin/main
