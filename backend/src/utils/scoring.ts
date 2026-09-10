export function sameAnswerSet(selected: string[], correct: string[]): boolean {
  if (selected.length !== correct.length) return false;
  const selectedSet = new Set(selected.map((value) => value.toUpperCase()));
  const correctSet = new Set(correct.map((value) => value.toUpperCase()));
  if (selectedSet.size !== selected.length || correctSet.size !== correct.length) return false;
  return [...selectedSet].every((value) => correctSet.has(value));
}

export function evaluateAnswer(selected: string[], correct: string[]): boolean {
  if (selected.length === 0) return false;
  return sameAnswerSet(selected, correct);
}

export function calculateExamScore(correctAnswers: number, totalQuestions: number, passingScore: number) {
  if (!Number.isInteger(totalQuestions) || totalQuestions <= 0) {
    throw new Error('totalQuestions must be a positive integer');
  }
  if (!Number.isInteger(correctAnswers) || correctAnswers < 0 || correctAnswers > totalQuestions) {
    throw new Error('correctAnswers must be between 0 and totalQuestions');
  }
  const percentage = Number(((correctAnswers / totalQuestions) * 100).toFixed(2));
  const score = Math.round(percentage * 10);
  return {
    correctAnswers,
    missedAnswers: totalQuestions - correctAnswers,
    percentage,
    score,
    passed: score >= passingScore,
  };
}
