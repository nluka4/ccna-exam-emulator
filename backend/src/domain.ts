export type QuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE';
export type ExamStatus = 'IN_PROGRESS' | 'COMPLETED';

export interface QuestionOptionSnapshot {
  label: string;
  text: string;
  order: number;
}

export interface QuestionSnapshot {
  id: string;
  topicId: string;
  topicName: string;
  dayNumber: number;
  questionText: string;
  questionType: QuestionType;
}

/** Question shape sent to the client WHILE an exam is in progress. Never includes correct answers. */
export interface ExamQuestionDTO {
  attemptQuestionId: string;
  position: number;
  questionText: string;
  questionType: QuestionType;
  topicName: string;
  dayNumber: number;
  options: { label: string; text: string }[];
  selectedOptionLabels: string[] | null;
}

/** Full review shape sent AFTER an exam is completed. Includes correct answers + explanation. */
export interface ExamReviewQuestionDTO extends ExamQuestionDTO {
  correctOptionLabels: string[];
  explanation: string;
  isCorrect: boolean;
}