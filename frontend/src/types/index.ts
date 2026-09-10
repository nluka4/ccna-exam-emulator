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
  order: number;
}

export interface Question {
  id: string;
  externalId: string | null;
  questionText: string;
  questionType: QuestionType;
  explanation: string;
  topic: Pick<Topic, 'id' | 'dayNumber' | 'name' | 'slug'>;
  options: QuestionOption[];
}

export interface ExamQuestion {
  attemptQuestionId: string;
  position: number;
  questionText: string;
  questionType: QuestionType;
  topicId: string;
  topicName: string;
  dayNumber: number;
  options: Array<{ label: string; text: string }>;
  selectedOptionLabels: string[];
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
  correctAnswers: number | null;
  missedAnswers: number | null;
  percentage: number | null;
  score: number | null;
  passed: boolean | null;
  startedAt: string;
  completedAt: string | null;
  questions: Array<ExamQuestion | ExamReviewQuestion>;
}

export interface ExamHistoryItem {
  id: string;
  completedAt: string | null;
  totalQuestions: number;
  correctAnswers: number | null;
  missedAnswers: number | null;
  percentage: number | null;
  score: number | null;
  passed: boolean | null;
}

export interface ImportSummary {
  batchId: string | null;
  totalRows: number;
  validRows: number;
  invalidRows: number;
  importedCount: number;
  validQuestions: Array<{ row: number; externalId: string | null; dayNumber: number; topic: string; question: string }>;
  errors: Array<{ row: number; externalId?: string; error: string }>;
}

export interface StatisticsOverview {
  totalExams: number;
  averagePercentage: number;
  bestScore: number;
  totalQuestionsAnswered: number;
  overallAccuracy: number;
}

export interface HistoryPoint {
  id: string;
  date: string | null;
  totalQuestions: number;
  correctAnswers: number;
  missedAnswers: number;
  percentage: number;
  score: number;
  passed: boolean;
}
