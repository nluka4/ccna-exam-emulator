export type QuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE';
export type ExamStatus = 'IN_PROGRESS' | 'COMPLETED';

export interface Topic {
  id: string;
  dayNumber: number;
  name: string;
  slug: string;
  description: string | null;
  category: string | null;
  order: number;
  questionCount: number;
}

export interface QuestionOption {
  id: string;
  label: string;
  text: string;
  isCorrect: boolean;
}

export interface Question {
  id: string;
  externalId: string | null;
  topicId: string;
  topicName: string;
  dayNumber: number;
  questionText: string;
  questionType: QuestionType;
  explanation: string;
  options: QuestionOption[];
}

export interface ExamQuestion {
  attemptQuestionId: string;
  position: number;
  questionText: string;
  questionType: QuestionType;
  topicName: string;
  dayNumber: number;
  options: { label: string; text: string }[];
  selectedOptionLabels: string[] | null;
}

export interface ExamReviewQuestion extends ExamQuestion {
  correctOptionLabels: string[];
  explanation: string;
  isCorrect: boolean;
}

export interface ExamAttempt {
  id: string;
  status: ExamStatus;
  totalQuestions: number;
  correctAnswers: number;
  missedAnswers: number;
  percentage: number | null;
  score: number | null;
  passed: boolean | null;
  startedAt: string;
  completedAt: string | null;
  questions: (ExamQuestion | ExamReviewQuestion)[];
}

export interface ExamHistoryItem {
  id: string;
  completedAt: string;
  totalQuestions: number;
  correctAnswers: number;
  missedAnswers: number;
  percentage: number | null;
  score: number | null;
  passed: boolean | null;
}

export interface StatisticsOverview {
  totalExams: number;
  averagePercentage: number;
  bestScore: number;
  totalQuestionsAnswered: number;
  overallAccuracy: number;
}

export interface ImportSummary {
  batchId: string;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  importedCount: number;
  status: 'COMPLETED' | 'COMPLETED_WITH_ERRORS' | 'FAILED';
  errors: { row: number; error: string }[];
}

export interface ApiErrorShape {
  success: false;
  error: { code: string; message: string; details?: unknown };
}