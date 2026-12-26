import { ExamMode } from '@prisma/client';
import { statisticsRepository } from '../repositories/statisticsRepository';

/** Without a mode, both mock exams and practice exams count. */
export const statisticsService = {
  async getOverview(mode?: ExamMode) {
    const attempts = await statisticsRepository.listCompletedChronological(mode);
    const totalExams = attempts.length;
    const totalQuestionsAnswered = attempts.reduce((sum, attempt) => sum + attempt.totalQuestions, 0);
    const totalCorrect = attempts.reduce((sum, attempt) => sum + (attempt.earnedPoints ?? attempt.correctAnswers ?? 0), 0);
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

  async getHistorySeries(mode?: ExamMode) {
    const attempts = await statisticsRepository.listCompletedChronological(mode);
    return attempts.map((attempt) => ({
      id: attempt.id,
      mode: attempt.mode,
      date: attempt.completedAt,
      totalQuestions: attempt.totalQuestions,
      correctAnswers: attempt.correctAnswers ?? 0,
      missedAnswers: attempt.missedAnswers ?? 0,
      earnedPoints: attempt.earnedPoints ?? attempt.correctAnswers ?? 0,
      labCount: attempt.labCount,
      percentage: attempt.percentage ?? 0,
      score: attempt.score ?? 0,
      passed: attempt.passed ?? false,
    }));
  },
};
