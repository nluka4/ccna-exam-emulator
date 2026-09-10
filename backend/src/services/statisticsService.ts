import { statisticsRepository } from '../repositories/statisticsRepository';

export const statisticsService = {
  async getOverview() {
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