import {
  DragDropSpec,
  parseChoiceAnswer,
  parseChoiceOptions,
  parseDragDrop,
  validateChoiceKey,
} from './convertedExam/questionParsing';

export type IneligibilityCode =
  | 'NO_DOMAIN'
  | 'UNSCORED_TYPE'
  | 'UNKNOWN_ANSWER'
  | 'MISSING_QUESTION_TEXT'
  | 'INVALID_OPTIONS'
  | 'INVALID_ANSWER_KEY'
  | 'DRAG_DROP_UNVALIDATED'
  | 'EXHIBIT_NOT_APPROVED'
  | 'OCR_REVIEW_PENDING';

export interface IneligibilityReason {
  code: IneligibilityCode;
  message: string;
}

export interface ReviewFlag {
  issue: string;
  source: string;
}

export interface EligibilityInput {
  questionType: string;
  questionText: string;
  domain: string | null;
  answerKnown: boolean;
  rawOptions: string | null;
  rawCorrectAnswer: string | null;
  options: Array<{ label: string; isCorrect: boolean }>;
  dragDrop: unknown;
  exhibitRequired: boolean;
  exhibitApprovedAt: Date | string | null;
  exhibitImagePath: string | null;
  questionImagePath?: string | null;
  reviewFlags: unknown;
  reviewResolvedAt: Date | string | null;
}

/** OCR review notes that make the stored text or key unreliable for scoring until resolved. */
const BLOCKING_REVIEW_PATTERNS = [
  /choice labels or text need review/i,
  /check ocr labels/i,
  /question text needs review/i,
];

export function readReviewFlags(value: unknown): ReviewFlag[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (entry && typeof entry === 'object' && typeof (entry as ReviewFlag).issue === 'string') {
      const flag = entry as ReviewFlag;
      return [{ issue: flag.issue, source: typeof flag.source === 'string' ? flag.source : 'review.csv' }];
    }
    return [];
  });
}

export function isBlockingReviewFlag(flag: ReviewFlag): boolean {
  return BLOCKING_REVIEW_PATTERNS.some((pattern) => pattern.test(flag.issue));
}

export function readDragDropSpec(value: unknown): DragDropSpec | null {
  if (!value || typeof value !== 'object') return null;
  const spec = value as DragDropSpec;
  if (!Array.isArray(spec.items) || !Array.isArray(spec.targets) || !Array.isArray(spec.key)) return null;
  return spec;
}

/** Problems that prevent reliable scoring, independent of mock-specific requirements. */
export function scoringIssues(question: EligibilityInput): IneligibilityReason[] {
  const reasons: IneligibilityReason[] = [];
  const type = question.questionType;
  if (type === 'LAB' || type === 'OTHER') {
    return [{ code: 'UNSCORED_TYPE', message: type === 'LAB' ? 'Lab items are played and scored in the Labs section, not as questions' : 'Other items are browse-only and never scored' }];
  }
  if (!question.questionText.trim()) reasons.push({ code: 'MISSING_QUESTION_TEXT', message: 'Question text is empty' });

  if (type === 'SINGLE_CHOICE' || type === 'MULTIPLE_CHOICE') {
    if (question.rawOptions !== null || question.rawCorrectAnswer !== null) {
      const parsedOptions = parseChoiceOptions(question.rawOptions ?? '');
      const answer = parseChoiceAnswer(question.rawCorrectAnswer ?? '');
      if (!answer.known || !question.answerKnown) {
        reasons.push({ code: 'UNKNOWN_ANSWER', message: 'The correct answer is UNKNOWN; add it manually before this item can be scored' });
      }
      if (parsedOptions.issues.length > 0) {
        reasons.push({ code: 'INVALID_OPTIONS', message: parsedOptions.issues.join('; ') });
      }
      const keyIssues = validateChoiceKey({ questionType: type, questionText: question.questionText, options: parsedOptions.options, answer });
      if (keyIssues.length > 0) reasons.push({ code: 'INVALID_ANSWER_KEY', message: keyIssues.join('; ') });
    } else {
      const correct = question.options.filter((option) => option.isCorrect).length;
      if (!question.answerKnown || correct === 0) {
        reasons.push({ code: 'UNKNOWN_ANSWER', message: 'No correct answer is stored for this question' });
      }
      if (question.options.length < 2) reasons.push({ code: 'INVALID_OPTIONS', message: 'Fewer than two answer options' });
      if (type === 'SINGLE_CHOICE' && correct > 1) reasons.push({ code: 'INVALID_ANSWER_KEY', message: 'Single-choice question has several correct options' });
      if (type === 'MULTIPLE_CHOICE' && correct === 1) reasons.push({ code: 'INVALID_ANSWER_KEY', message: 'Multiple-choice question has only one correct option' });
    }
    return reasons;
  }

  if (type === 'DRAG_AND_DROP') {
    const spec = question.rawOptions !== null
      ? parseDragDrop(question.rawOptions, question.rawCorrectAnswer ?? '')
      : readDragDropSpec(question.dragDrop);
    if (!spec) {
      reasons.push({ code: 'DRAG_DROP_UNVALIDATED', message: 'No drag-and-drop definition is stored' });
    } else if (!spec.answerKnown || !question.answerKnown) {
      reasons.push({ code: 'UNKNOWN_ANSWER', message: 'The drag-and-drop answer mapping is UNKNOWN' });
    } else if (!spec.validated) {
      reasons.push({
        code: 'DRAG_DROP_UNVALIDATED',
        message: `Mapping could not be validated: ${spec.issues.join('; ') || 'unknown problem'}. Use the image review view.`,
      });
    }
    return reasons;
  }

  return [{ code: 'UNSCORED_TYPE', message: `Unsupported question type ${type}` }];
}

/** Every reason a question cannot appear in the scored CCNA mock exam (empty = eligible). */
export function mockIneligibility(question: EligibilityInput): IneligibilityReason[] {
  const reasons = scoringIssues(question);
  if (!question.domain) reasons.push({ code: 'NO_DOMAIN', message: 'No CCNA blueprint domain is assigned' });
  // Exams show the question picture without its spoiler header, so only a question with
  // neither a picture nor an approved exhibit is missing its topology or output.
  if (question.exhibitRequired && !question.questionImagePath && !(question.exhibitApprovedAt && question.exhibitImagePath)) {
    reasons.push({ code: 'EXHIBIT_NOT_APPROVED', message: 'Exhibit-dependent question has no picture; upload one that does not show the answer' });
  }
  if (!question.reviewResolvedAt) {
    const blocking = readReviewFlags(question.reviewFlags).filter(isBlockingReviewFlag);
    if (blocking.length > 0) {
      reasons.push({
        code: 'OCR_REVIEW_PENDING',
        message: `OCR review pending: ${blocking.map((flag) => flag.issue).join(' ')} Mark the review resolved after checking the image.`,
      });
    }
  }
  return reasons;
}
