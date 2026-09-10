import { describe, expect, it } from 'vitest';
import { calculateExamScore, evaluateAnswer } from '../src/utils/scoring';

describe('exam scoring', () => {
  it('evaluates SINGLE_CHOICE answers', () => {
    expect(evaluateAnswer(['B'], ['B'])).toBe(true);
    expect(evaluateAnswer(['A'], ['B'])).toBe(false);
  });

  it('evaluates MULTIPLE_CHOICE using exact set matching regardless of order', () => {
    expect(evaluateAnswer(['C', 'A'], ['A', 'C'])).toBe(true);
    expect(evaluateAnswer(['A'], ['A', 'C'])).toBe(false);
    expect(evaluateAnswer(['A', 'B', 'C'], ['A', 'C'])).toBe(false);
  });

  it('counts an unanswered question as incorrect', () => {
    expect(evaluateAnswer([], ['B'])).toBe(false);
  });

  it('calculates percentage and scaled score', () => {
    expect(calculateExamScore(7, 10, 825)).toEqual({
      correctAnswers: 7,
      missedAnswers: 3,
      percentage: 70,
      score: 700,
      passed: false,
    });
  });

  it('calculates pass/fail using the configured threshold', () => {
    expect(calculateExamScore(33, 40, 825).score).toBe(825);
    expect(calculateExamScore(33, 40, 825).passed).toBe(true);
    expect(calculateExamScore(32, 40, 825).passed).toBe(false);
  });
});
