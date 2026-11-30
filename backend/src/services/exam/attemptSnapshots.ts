import { ExamAttemptQuestion } from '@prisma/client';
import { QuestionWithRelations } from '../../repositories/questionRepository';
import {
  DragDropDefinitionDTO,
  DragDropPairDTO,
  ExamQuestionDTO,
  ExamReviewQuestionDTO,
  QuestionSnapshot,
  ScoredQuestionType,
  SnapshotOption,
} from '../../types/domain';
import { CCNA_DOMAIN_LABELS, CcnaDomainKey } from '../../utils/ccnaDomains';
import { evaluateAnswer } from '../../utils/scoring';
import { optionLabel, shuffle } from '../../utils/shuffle';
import { scoreDragDrop } from '../convertedExam/questionParsing';
import { readDragDropSpec } from '../questionEligibility';

export interface AttemptQuestionCreateData {
  questionId: string;
  position: number;
  questionSnapshot: QuestionSnapshot;
  optionsSnapshot: SnapshotOption[];
  /** Choice questions: correct labels. Drag-and-drop: the keyed target/item pairs. */
  correctAnswersSnapshot: string[] | DragDropPairDTO[];
  explanationSnapshot: string;
}

/**
 * Options that refer to other options by position or letter ("All of the above",
 * "Both A and C") would change meaning if reordered, so such questions keep their order.
 */
export function canShuffleOptions(options: Array<{ text: string }>): boolean {
  const positional = /\b(all|none|both|neither|any) of (the )?(above|below|these|those|the previous)\b|\b(options?|answers?|choices?)\s+[A-H]\b|\b[A-H]\s+(and|or|&)\s+[A-H]\b|\babove\b|\bbelow\b/i;
  return !options.some((option) => positional.test(option.text));
}

export function buildSnapshot(question: QuestionWithRelations, position: number, shuffleChoices: boolean): AttemptQuestionCreateData {
  const type = question.questionType as ScoredQuestionType;
  const base: QuestionSnapshot = {
    questionId: question.id,
    topicId: question.topic?.id ?? null,
    topicName: question.topic?.name ?? null,
    dayNumber: question.topic?.dayNumber ?? null,
    questionText: question.questionText,
    questionType: type,
    externalId: question.externalId,
    domain: question.domain,
    sourceExam: question.sourceExam,
    sourceQuestionNumber: question.sourceQuestionNumber,
    codeBlock: question.codeBlock,
    referencesText: question.referencesText,
    exhibitImagePath: question.exhibitApprovedAt ? question.exhibitImagePath : null,
    questionImagePath: question.questionImagePath,
    answerImagePath: question.answerImagePath,
    dragDrop: null,
  };

  if (type === 'DRAG_AND_DROP') {
    const spec = readDragDropSpec(question.dragDrop);
    if (!spec) throw new Error(`Question ${question.id} has no drag-and-drop definition`);
    // Targets keep their order (they can be ordered steps or levels); items are only a palette.
    const items = shuffleChoices ? shuffle(spec.items) : [...spec.items];
    base.dragDrop = { mode: spec.mode, items, targets: [...spec.targets] };
    return {
      questionId: question.id,
      position,
      questionSnapshot: base,
      optionsSnapshot: [],
      correctAnswersSnapshot: spec.key.map(({ targetId, itemId }) => ({ targetId, itemId })),
      explanationSnapshot: question.explanation,
    };
  }

  const ordered = shuffleChoices && canShuffleOptions(question.options) ? shuffle(question.options) : [...question.options];
  const options = ordered.map((option, index) => ({
    label: optionLabel(index),
    text: option.text,
    order: index,
    isCorrect: option.isCorrect,
  }));
  return {
    questionId: question.id,
    position,
    questionSnapshot: base,
    optionsSnapshot: options.map(({ label, text, order }) => ({ label, text, order })),
    correctAnswersSnapshot: options.filter((option) => option.isCorrect).map((option) => option.label),
    explanationSnapshot: question.explanation,
  };
}

export function readSnapshot(value: unknown): QuestionSnapshot {
  return value as QuestionSnapshot;
}

export function readOptions(value: unknown): SnapshotOption[] {
  if (!Array.isArray(value)) return [];
  return (value as SnapshotOption[]).slice().sort((a, b) => a.order - b.order);
}

export function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

export function readPairs(value: unknown): DragDropPairDTO[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((pair) => {
    if (pair && typeof pair === 'object' && typeof (pair as DragDropPairDTO).targetId === 'string' && typeof (pair as DragDropPairDTO).itemId === 'string') {
      return [{ targetId: (pair as DragDropPairDTO).targetId, itemId: (pair as DragDropPairDTO).itemId }];
    }
    return [];
  });
}

export function isAnswered(question: ExamAttemptQuestion): boolean {
  const snapshot = readSnapshot(question.questionSnapshot);
  return snapshot.questionType === 'DRAG_AND_DROP'
    ? readPairs(question.response).length > 0
    : readStringArray(question.selectedOptionLabels).length > 0;
}

export function evaluateAttemptQuestion(question: ExamAttemptQuestion): boolean {
  const snapshot = readSnapshot(question.questionSnapshot);
  if (snapshot.questionType === 'DRAG_AND_DROP') {
    return scoreDragDrop(readPairs(question.correctAnswersSnapshot), readPairs(question.response));
  }
  return evaluateAnswer(readStringArray(question.selectedOptionLabels), readStringArray(question.correctAnswersSnapshot));
}

function attemptImageUrl(attemptId: string, attemptQuestionId: string, kind: 'exhibit' | 'picture' | 'question-image' | 'answer-image') {
  return `/api/exams/${attemptId}/questions/${attemptQuestionId}/${kind}`;
}

export function toActiveQuestionDto(question: ExamAttemptQuestion, locked = false): ExamQuestionDTO {
  const snapshot = readSnapshot(question.questionSnapshot);
  const domain = snapshot.domain ?? null;
  const dragDrop: DragDropDefinitionDTO | null = snapshot.dragDrop
    ? { mode: snapshot.dragDrop.mode, items: snapshot.dragDrop.items, targets: snapshot.dragDrop.targets }
    : null;
  return {
    attemptQuestionId: question.id,
    position: question.position,
    questionText: snapshot.questionText,
    questionType: snapshot.questionType,
    topicId: snapshot.topicId ?? null,
    topicName: snapshot.topicName ?? null,
    dayNumber: snapshot.dayNumber ?? null,
    domain,
    domainLabel: domain ? CCNA_DOMAIN_LABELS[domain as CcnaDomainKey] ?? domain : null,
    codeBlock: snapshot.codeBlock ?? null,
    exhibitUrl: snapshot.exhibitImagePath ? attemptImageUrl(question.attemptId, question.id, 'exhibit') : null,
    pictureUrl: snapshot.questionImagePath ? attemptImageUrl(question.attemptId, question.id, 'picture') : null,
    options: readOptions(question.optionsSnapshot).map(({ label, text }) => ({ label, text })),
    dragDrop,
    selectedOptionLabels: readStringArray(question.selectedOptionLabels),
    dragDropResponse: readPairs(question.response),
    answered: isAnswered(question),
    locked,
  };
}

export function toReviewQuestionDto(question: ExamAttemptQuestion): ExamReviewQuestionDTO {
  const snapshot = readSnapshot(question.questionSnapshot);
  const dragDropQuestion = snapshot.questionType === 'DRAG_AND_DROP';
  return {
    ...toActiveQuestionDto(question, true),
    correctOptionLabels: dragDropQuestion ? [] : readStringArray(question.correctAnswersSnapshot),
    correctDragDrop: dragDropQuestion ? readPairs(question.correctAnswersSnapshot) : [],
    explanation: question.explanationSnapshot,
    referencesText: snapshot.referencesText ?? null,
    isCorrect: question.isCorrect === true,
    source: snapshot.sourceExam || snapshot.externalId
      ? { externalId: snapshot.externalId ?? null, exam: snapshot.sourceExam ?? null, questionNumber: snapshot.sourceQuestionNumber ?? null }
      : null,
    questionImageUrl: snapshot.questionImagePath ? attemptImageUrl(question.attemptId, question.id, 'question-image') : null,
    answerImageUrl: snapshot.answerImagePath ? attemptImageUrl(question.attemptId, question.id, 'answer-image') : null,
  };
}
