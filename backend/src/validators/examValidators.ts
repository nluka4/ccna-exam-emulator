import { z } from 'zod';

export const uuidSchema = z.string().uuid();

export const statisticsQuerySchema = z.object({ mode: z.enum(['PRACTICE', 'MOCK']).optional() });

export const startExamSchema = z.object({
  topicIds: z.array(z.string().uuid()).min(1),
  questionCount: z.union([z.number().int().positive().max(1000), z.literal('ALL')]),
  randomizeQuestions: z.boolean().default(true),
  randomizeAnswers: z.boolean().default(true),
});

const dragDropPairSchema = z.object({
  targetId: z.string().trim().min(1).max(16),
  itemId: z.string().trim().min(1).max(16),
}).strict();

export const submitAnswerSchema = z.object({
  selectedOptionLabels: z.array(z.string().trim().min(1).max(8)).max(32).optional(),
  dragDropResponse: z.array(dragDropPairSchema).max(400).optional(),
}).strict();

export const attemptImageKindSchema = z.enum(['exhibit', 'picture', 'question-image', 'answer-image']);
export const questionImageKindSchema = z.enum(['question', 'answer', 'exhibit', 'picture']);

const questionTypeSchema = z.enum(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'DRAG_AND_DROP', 'LAB', 'OTHER']);
const domainSchema = z.enum([
  'NETWORK_FUNDAMENTALS',
  'NETWORK_ACCESS',
  'IP_CONNECTIVITY',
  'IP_SERVICES',
  'SECURITY_FUNDAMENTALS',
  'AUTOMATION_PROGRAMMABILITY',
]);
const booleanQuery = z.enum(['true', 'false']).transform((value) => value === 'true');

export const listQuestionsQuerySchema = z.object({
  search: z.string().trim().max(300).optional(),
  topicId: z.string().uuid().optional(),
  questionType: questionTypeSchema.optional(),
  dayMin: z.coerce.number().int().positive().optional(),
  dayMax: z.coerce.number().int().positive().optional(),
  domain: z.union([domainSchema, z.literal('UNASSIGNED')]).optional(),
  sourceExam: z.string().trim().min(1).max(100).optional(),
  origin: z.enum(['IMPORTED', 'COURSE']).optional(),
  hasReviewFlags: booleanQuery.optional(),
  mockEligible: booleanQuery.optional(),
  ineligibleReason: z.string().trim().max(40).optional(),
}).refine((value) => value.dayMin === undefined || value.dayMax === undefined || value.dayMin <= value.dayMax, {
  message: 'dayMin cannot be greater than dayMax',
});

export const updateQuestionSchema = z.object({
  domain: domainSchema.nullable().optional(),
  questionType: questionTypeSchema.optional(),
  questionText: z.string().max(20_000).optional(),
  codeBlock: z.string().max(50_000).nullable().optional(),
  explanation: z.string().max(50_000).optional(),
  referencesText: z.string().max(5_000).nullable().optional(),
  rawOptions: z.string().max(20_000).optional(),
  rawCorrectAnswer: z.string().max(20_000).optional(),
  exhibitRequired: z.boolean().optional(),
  reviewResolved: z.boolean().optional(),
  /** Course day the question belongs to; null removes it from the course topics. */
  topicDay: z.number().int().min(1).max(500).nullable().optional(),
}).strict();
