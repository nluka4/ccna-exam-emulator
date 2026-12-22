export type AppQuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE';
/** LAB items only occur in mock exams; they are answered through a lab session. */
export type ScoredQuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'DRAG_AND_DROP' | 'LAB';

export interface SnapshotOption {
  label: string;
  text: string;
  order: number;
}

export interface DragDropPairDTO {
  targetId: string;
  itemId: string;
}

export interface DragDropDefinitionDTO {
  mode: 'TARGET' | 'CATEGORY';
  items: Array<{ id: string; text: string }>;
  targets: Array<{ id: string; text: string }>;
}

/**
 * Immutable copy of a question taken when an attempt starts. Fields added after the
 * first release are optional so older attempts remain readable.
 */
export interface QuestionSnapshot {
  questionId: string;
  topicId: string | null;
  topicName: string | null;
  dayNumber: number | null;
  questionText: string;
  questionType: ScoredQuestionType;
  externalId?: string | null;
  domain?: string | null;
  sourceExam?: string | null;
  sourceQuestionNumber?: number | null;
  codeBlock?: string | null;
  referencesText?: string | null;
  /** Approved spoiler-free exhibit: the only image an active attempt may show. */
  exhibitImagePath?: string | null;
  /** Original screenshots: only served after the attempt is completed. */
  questionImagePath?: string | null;
  answerImagePath?: string | null;
  dragDrop?: DragDropDefinitionDTO | null;
  /** Private until the attempt is completed. */
  labTitle?: string | null;
}

/** Question shape sent WHILE an attempt is in progress. Never contains answers or answer media. */
export interface ExamQuestionDTO {
  attemptQuestionId: string;
  position: number;
  questionText: string;
  questionType: ScoredQuestionType;
  topicId: string | null;
  topicName: string | null;
  dayNumber: number | null;
  domain: string | null;
  domainLabel: string | null;
  codeBlock: string | null;
  exhibitUrl: string | null;
  /** The original question page without its header and answer choices (no spoilers). */
  pictureUrl: string | null;
  options: Array<{ label: string; text: string }>;
  dragDrop: DragDropDefinitionDTO | null;
  selectedOptionLabels: string[];
  dragDropResponse: DragDropPairDTO[];
  answered: boolean;
  locked: boolean;
  /** Set for LAB items: the session that holds the console state. */
  labSessionId: string | null;
}

export interface ExamReviewQuestionDTO extends ExamQuestionDTO {
  correctOptionLabels: string[];
  correctDragDrop: DragDropPairDTO[];
  explanation: string;
  referencesText: string | null;
  isCorrect: boolean;
  source: { externalId: string | null; exam: string | null; questionNumber: number | null } | null;
  questionImageUrl: string | null;
  answerImageUrl: string | null;
  /** Points earned for this item, 0-1. Labs can earn partial credit. */
  earned: number;
  lab: { title: string; fraction: number; timeSeconds: number; objectives: Array<{ title: string; passed: boolean; earned: number; points: number }> } | null;
}

export interface CsvQuestionCandidate {
  row: number;
  externalId?: string;
  dayNumber: number;
  topicName: string;
  questionType: AppQuestionType;
  questionText: string;
  explanation: string;
  options: Array<{ label: string; text: string; isCorrect: boolean; order: number }>;
}

export interface CsvRowError {
  row: number;
  externalId?: string;
  error: string;
}
