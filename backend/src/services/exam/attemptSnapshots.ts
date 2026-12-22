import { ExamAttemptQuestion, ExamStatus } from '@prisma/client';
import { LabDefinition } from '../../labs/definition';
import { LabGrade } from '../../labs/grade';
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
import { buildState } from '../../labs/engine/engine';

/** Parts of a lab session that attempt views need; never the live state or the definition. */
export interface AttemptLab { id: string; status: ExamStatus; changed: boolean; fraction: number | null; grade: unknown; openedAt: Date | null; completedAt: Date | null }
export type AttemptQuestion = ExamAttemptQuestion & { labSession?: AttemptLab | null };

export interface LabItemSource { id: string; externalId: string; questionId: string | null; version: number; title: string; domain: string; content: unknown; question: QuestionWithRelations | null }

export interface AttemptQuestionCreateData {
  questionId: string;
  position: number;
  questionSnapshot: QuestionSnapshot;
  optionsSnapshot: SnapshotOption[];
  /** Choice questions: correct labels. Drag-and-drop: the keyed target/item pairs. */
  correctAnswersSnapshot: string[] | DragDropPairDTO[];
  explanationSnapshot: string;
  lab?: { labId: string; externalId: string; version: number; definition: unknown; state: unknown };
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

/** A mock position answered at a console. The imported source page is deliberately left out. */
export function buildLabSnapshot(lab: LabItemSource, position: number): AttemptQuestionCreateData {
  const definition = lab.content as LabDefinition;
  return {
    questionId: lab.questionId!,
    position,
    questionSnapshot: {
      questionId: lab.questionId!, topicId: lab.question?.topic?.id ?? null, topicName: lab.question?.topic?.name ?? null, dayNumber: lab.question?.topic?.dayNumber ?? null,
      questionText: 'Interactive lab', questionType: 'LAB', externalId: lab.externalId, domain: lab.domain, sourceExam: lab.question?.sourceExam ?? null, sourceQuestionNumber: lab.question?.sourceQuestionNumber ?? null,
      exhibitImagePath: null, questionImagePath: null, answerImagePath: null, dragDrop: null, labTitle: lab.title,
    },
    optionsSnapshot: [],
    correctAnswersSnapshot: [],
    explanationSnapshot: '',
    lab: { labId: lab.id, externalId: lab.externalId, version: lab.version, definition, state: buildState(definition.network) },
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

export function isAnswered(question: AttemptQuestion): boolean {
  const snapshot = readSnapshot(question.questionSnapshot);
  if (snapshot.questionType === 'LAB') return question.labSession?.changed ?? false;
  return snapshot.questionType === 'DRAG_AND_DROP'
    ? readPairs(question.response).length > 0
    : readStringArray(question.selectedOptionLabels).length > 0;
}

/** Share of the item's single point: theory is all or nothing, labs use their closed session's grade. */
export function earnedFraction(question: AttemptQuestion): number {
  if (readSnapshot(question.questionSnapshot).questionType !== 'LAB') return evaluateAttemptQuestion(question) ? 1 : 0;
  return question.labSession?.status === 'COMPLETED' ? question.labSession.fraction ?? 0 : 0;
}

export function evaluateAttemptQuestion(question: AttemptQuestion): boolean {
  const snapshot = readSnapshot(question.questionSnapshot);
  if (snapshot.questionType === 'LAB') return question.labSession?.status === 'COMPLETED' && question.labSession.fraction === 1;
  if (snapshot.questionType === 'DRAG_AND_DROP') {
    return scoreDragDrop(readPairs(question.correctAnswersSnapshot), readPairs(question.response));
  }
  return evaluateAnswer(readStringArray(question.selectedOptionLabels), readStringArray(question.correctAnswersSnapshot));
}

function attemptImageUrl(attemptId: string, attemptQuestionId: string, kind: 'exhibit' | 'picture' | 'question-image' | 'answer-image') {
  return `/api/exams/${attemptId}/questions/${attemptQuestionId}/${kind}`;
}

export function toActiveQuestionDto(question: AttemptQuestion, locked = false): ExamQuestionDTO {
  const snapshot = readSnapshot(question.questionSnapshot);
  const domain = snapshot.domain ?? null;
  const lab = snapshot.questionType === 'LAB';
  const dragDrop: DragDropDefinitionDTO | null = snapshot.dragDrop
    ? { mode: snapshot.dragDrop.mode, items: snapshot.dragDrop.items, targets: snapshot.dragDrop.targets }
    : null;
  return {
    attemptQuestionId: question.id,
    position: question.position,
    questionText: snapshot.questionText,
    questionType: snapshot.questionType,
    topicId: lab ? null : snapshot.topicId ?? null,
    // The course topic of a lab would hint at its solution while the exam runs.
    topicName: lab ? null : snapshot.topicName ?? null,
    dayNumber: lab ? null : snapshot.dayNumber ?? null,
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
    labSessionId: question.labSession?.id ?? null,
  };
}

function labReview(question: AttemptQuestion, title: string): ExamReviewQuestionDTO['lab'] {
  const session = question.labSession;
  if (!session) return null;
  const grade = session.grade as LabGrade | null;
  return {
    title,
    fraction: session.fraction ?? 0,
    timeSeconds: session.openedAt && session.completedAt ? Math.max(0, Math.round((session.completedAt.getTime() - session.openedAt.getTime()) / 1000)) : 0,
    objectives: (grade?.objectives ?? []).map((objective) => ({ title: objective.title, passed: objective.passed, earned: objective.earned, points: objective.weight })),
  };
}

export function toReviewQuestionDto(question: AttemptQuestion): ExamReviewQuestionDTO {
  const snapshot = readSnapshot(question.questionSnapshot);
  const dragDropQuestion = snapshot.questionType === 'DRAG_AND_DROP';
  return {
    ...toActiveQuestionDto(question, true),
    correctOptionLabels: dragDropQuestion ? [] : readStringArray(question.correctAnswersSnapshot),
    correctDragDrop: dragDropQuestion ? readPairs(question.correctAnswersSnapshot) : [],
    explanation: question.explanationSnapshot,
    referencesText: snapshot.referencesText ?? null,
    isCorrect: question.isCorrect === true,
    earned: question.earnedFraction ?? (question.isCorrect === true ? 1 : 0),
    lab: snapshot.questionType === 'LAB' ? labReview(question, snapshot.labTitle ?? 'Lab') : null,
    topicId: snapshot.topicId ?? null,
    topicName: snapshot.topicName ?? null,
    dayNumber: snapshot.dayNumber ?? null,
    source: snapshot.sourceExam || snapshot.externalId
      ? { externalId: snapshot.externalId ?? null, exam: snapshot.sourceExam ?? null, questionNumber: snapshot.sourceQuestionNumber ?? null }
      : null,
    questionImageUrl: snapshot.questionImagePath ? attemptImageUrl(question.attemptId, question.id, 'question-image') : null,
    answerImageUrl: snapshot.answerImagePath ? attemptImageUrl(question.attemptId, question.id, 'answer-image') : null,
  };
}
