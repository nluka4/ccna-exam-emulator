import { z } from 'zod';

export const startExamSchema = z.object({
  topicIds: z.array(z.string().uuid()).min(1, 'Select at least one topic'),
  questionCount: z.union([z.number().int().positive(), z.literal('ALL')]),
  randomizeQuestions: z.boolean().default(true),
  randomizeAnswers: z.boolean().default(true),
});

export const submitAnswerSchema = z.object({
  selectedOptionLabels: z.array(z.string().min(1)).default([]),
});

export const listQuestionsQuerySchema = z.object({
  search: z.string().optional(),
  topicId: z.string().uuid().optional(),
  questionType: z.enum(['SINGLE_CHOICE', 'MULTIPLE_CHOICE']).optional(),
});