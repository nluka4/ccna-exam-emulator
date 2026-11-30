import { describe, expect, it } from 'vitest';
import { EligibilityInput, mockIneligibility } from '../src/services/questionEligibility';

const base: EligibilityInput = {
  questionType: 'SINGLE_CHOICE',
  questionText: 'Refer to the exhibit. Which route is used?',
  domain: 'IP_CONNECTIVITY',
  answerKnown: true,
  rawOptions: 'A. one || B. two',
  rawCorrectAnswer: 'A',
  options: [],
  dragDrop: null,
  exhibitRequired: true,
  exhibitApprovedAt: null,
  exhibitImagePath: null,
  questionImagePath: null,
  reviewFlags: [],
  reviewResolvedAt: null,
};

const codes = (input: EligibilityInput) => mockIneligibility(input).map((reason) => reason.code);

describe('mock eligibility of exhibit-dependent questions', () => {
  it('needs a picture: the question page or an approved exhibit', () => {
    expect(codes(base)).toEqual(['EXHIBIT_NOT_APPROVED']);
    expect(codes({ ...base, questionImagePath: 'exam-a/q08_question.png' })).toEqual([]);
    expect(codes({ ...base, exhibitImagePath: 'exhibits/x.png', exhibitApprovedAt: new Date() })).toEqual([]);
  });
});
