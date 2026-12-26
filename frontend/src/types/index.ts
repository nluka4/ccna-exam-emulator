export type QuestionType = 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'DRAG_AND_DROP' | 'LAB' | 'OTHER';
export type ExamStatus = 'IN_PROGRESS' | 'COMPLETED';
export type CcnaDomain =
  | 'NETWORK_FUNDAMENTALS'
  | 'NETWORK_ACCESS'
  | 'IP_CONNECTIVITY'
  | 'IP_SERVICES'
  | 'SECURITY_FUNDAMENTALS'
  | 'AUTOMATION_PROGRAMMABILITY';

export interface IneligibleReason {
  code: string;
  message: string;
}

export interface ReviewFlag {
  issue: string;
  source: string;
}

export interface DragDropItem {
  id: string;
  text: string;
}

export interface DragDropPair {
  targetId: string;
  itemId: string;
}

export interface DragDropDefinition {
  mode: 'TARGET' | 'CATEGORY';
  items: DragDropItem[];
  targets: DragDropItem[];
}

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
  domain: CcnaDomain | null;
  domainLabel: string | null;
  topic: Pick<Topic, 'id' | 'dayNumber' | 'name' | 'slug'> | null;
  source: { exam: string; questionNumber: number | null; category: string | null; pages: string | null; importBatchId: string | null } | null;
  codeBlock: string | null;
  referencesText: string | null;
  rawOptions: string | null;
  rawCorrectAnswer: string | null;
  answerKnown: boolean;
  dragDrop: (DragDropDefinition & { key: DragDropPair[]; validated: boolean; issues: string[] }) | null;
  options: QuestionOption[];
  /** picture: the question page without its header and answer choices (safe to show). */
  images: { question: string | null; answer: string | null; exhibit: string | null; picture: string | null };
  exhibitRequired: boolean;
  exhibitApprovedAt: string | null;
  reviewFlags: ReviewFlag[];
  reviewResolvedAt: string | null;
  scoringIssues: IneligibleReason[];
  mockEligible: boolean;
  ineligibleReasons: IneligibleReason[];
  lockedByActiveAttempt: boolean;
  updatedAt: string;
}

export interface QuestionSummary {
  total: number;
  imported: number;
  importedWithoutTopic: number;
  mockEligible: number;
  withWarnings: number;
  byDomain: Record<string, number>;
  eligibleByDomain: Record<string, number>;
  byType: Record<string, number>;
  ineligibleByReason: Record<string, number>;
  sourceExams: Array<{ exam: string; total: number; mockEligible: number; withWarnings: number }>;
}

export interface ArchivePreviewRow {
  externalId: string | null;
  exam: string | null;
  questionNumber: number | null;
  sourceFile: string;
  row: number;
  questionType: QuestionType | null;
  domain: CcnaDomain | null;
  sourceCategory: string | null;
  status: 'NEW' | 'DUPLICATE' | 'ERROR';
  questionPreview: string;
  hasQuestionImage: boolean;
  hasAnswerImage: boolean;
  warnings: string[];
  errors: string[];
  mockEligible: boolean;
  ineligibleReasons: IneligibleReason[];
}

export interface ArchivePreview {
  token: string;
  fileName: string;
  createdAt: string;
  totals: {
    rows: number;
    newRows: number;
    duplicates: number;
    errors: number;
    withWarnings: number;
    mockEligible: number;
    questionImages: number;
    answerImages: number;
    byType: Record<string, number>;
    ineligibleByReason: Record<string, number>;
  };
  exams: Array<{ exam: string; rows: number; byType: Record<string, number>; newRows: number; duplicates: number; errors: number; mockEligible: number; questionImages: number; answerImages: number }>;
  archiveWarnings: string[];
  sideFiles: { reviewCsv: string | null; pageMapCsv: string | null };
  rows: ArchivePreviewRow[];
}

export interface ArchiveCommitResult {
  batchId: string;
  fileName: string;
  totalRows: number;
  importedCount: number;
  skippedDuplicates: number;
  failedCount: number;
  assetsStored: number;
  assetsKept: number;
  imported: string[];
  duplicates: string[];
  failed: Array<{ externalId: string | null; sourceFile: string; row: number; reason: string }>;
}

export type ExamMode = 'PRACTICE' | 'MOCK';

export interface ExamQuestion {
  attemptQuestionId: string;
  position: number;
  questionText: string;
  questionType: QuestionType;
  topicId: string | null;
  topicName: string | null;
  dayNumber: number | null;
  domain: CcnaDomain | null;
  domainLabel: string | null;
  codeBlock: string | null;
  exhibitUrl: string | null;
  pictureUrl: string | null;
  options: Array<{ label: string; text: string }>;
  dragDrop: DragDropDefinition | null;
  selectedOptionLabels: string[];
  dragDropResponse: DragDropPair[];
  answered: boolean;
  locked: boolean;
  /** Set for LAB items: the console session that belongs to this position. */
  labSessionId?: string | null;
}

export interface ExamReviewQuestion extends ExamQuestion {
  correctOptionLabels: string[];
  correctDragDrop: DragDropPair[];
  explanation: string;
  referencesText: string | null;
  isCorrect: boolean;
  source: { externalId: string | null; exam: string | null; questionNumber: number | null } | null;
  questionImageUrl: string | null;
  answerImageUrl: string | null;
  /** Points earned for this item, 0-1. */
  earned?: number;
  /** `withheld` while a mock with labs runs. */
  lab?: { withheld?: boolean; title: string; fraction: number; timeSeconds: number; objectives: Array<{ title: string; passed: boolean; earned: number; points: number }> } | null;
}

export interface AnswerSubmission {
  selectedOptionLabels?: string[];
  dragDropResponse?: DragDropPair[];
}

export interface ExamAttempt {
  id: string;
  mode: ExamMode;
  status: ExamStatus;
  totalQuestions: number;
  answeredCount: number;
  correctAnswers: number | null;
  missedAnswers: number | null;
  percentage: number | null;
  score: number | null;
  passed: boolean | null;
  labCount?: number;
  earnedPoints?: number | null;
  startedAt: string;
  completedAt: string | null;
  questions: Array<ExamQuestion | ExamReviewQuestion>;
}

export interface ExamHistoryItem {
  id: string;
  mode: ExamMode;
  completedAt: string | null;
  totalQuestions: number;
  correctAnswers: number | null;
  missedAnswers: number | null;
  percentage: number | null;
  score: number | null;
  passed: boolean | null;
  labCount?: number;
  earnedPoints?: number | null;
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
  mode: ExamMode;
  date: string | null;
  totalQuestions: number;
  correctAnswers: number;
  missedAnswers: number;
  percentage: number;
  score: number;
  passed: boolean;
}

export interface DomainResult {
  domain: string;
  label: string;
  total: number;
  correct: number;
  /** Includes partial lab credit; missing in results stored before labs existed. */
  earned?: number;
  answered: number;
  percentage: number;
}

export interface MockDomainAvailability {
  domain: CcnaDomain;
  label: string;
  weight: number;
  required: number;
  eligible: number;
  labs: number;
  minLabs: number;
  maxLabs: number;
  deficit: number;
}

export interface MockAvailability {
  durationMinutes: number;
  defaultQuestionCount: number;
  maxQuestionCount: number;
  defaultLabCount: number;
  recommendedLabCount: number;
  labCount: number;
  totalLabs: number;
  labRange: { min: number; max: number } | null;
  problem: string | null;
  alternatives: Array<{ questionCount: number; labCount: number }>;
  requestedCount: number;
  feasible: boolean;
  totalEligible: number;
  largestFeasibleCount: number;
  domains: MockDomainAvailability[];
}

/** A mock attempt: while running only `current` is filled; once completed `questions` is the review. */
export interface MockState extends ExamAttempt {
  currentPosition: number;
  deadlineAt: string | null;
  durationMinutes: number | null;
  domainQuotas: Record<string, number> | null;
  domainResults: DomainResult[] | null;
  autoSubmitted: boolean;
  serverNow: string;
  remainingSeconds?: number | null;
  current: ExamQuestion | null;
}
