export type AppQuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE';

export interface SnapshotOption {
  label: string;
  text: string;
  order: number;
}

export interface QuestionSnapshot {
  questionId: string;
  topicId: string;
  topicName: string;
  dayNumber: number;
  questionText: string;
  questionType: AppQuestionType;
}

export interface ExamQuestionDTO {
  attemptQuestionId: string;
  position: number;
  questionText: string;
  questionType: AppQuestionType;
  topicId: string;
  topicName: string;
  dayNumber: number;
  options: Array<{ label: string; text: string }>;
  selectedOptionLabels: string[];
}

export interface ExamReviewQuestionDTO extends ExamQuestionDTO {
  correctOptionLabels: string[];
  explanation: string;
  isCorrect: boolean;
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
