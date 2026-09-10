import { z } from 'zod';

<<<<<<< HEAD
export const startExamSchema = z.object({
  topicIds: z.array(z.string().uuid()).min(1, 'Select at least one topic'),
  questionCount: z.union([z.number().int().positive(), z.literal('ALL')]),
=======
export const uuidSchema = z.string().uuid();

export const startExamSchema = z.object({
  topicIds: z.array(z.string().uuid()).min(1),
  questionCount: z.union([z.number().int().positive().max(1000), z.literal('ALL')]),
>>>>>>> origin/main
  randomizeQuestions: z.boolean().default(true),
  randomizeAnswers: z.boolean().default(true),
});

export const submitAnswerSchema = z.object({
<<<<<<< HEAD
  selectedOptionLabels: z.array(z.string().min(1)).default([]),
});

export const listQuestionsQuerySchema = z.object({
  search: z.string().optional(),
  topicId: z.string().uuid().optional(),
  questionType: z.enum(['SINGLE_CHOICE', 'MULTIPLE_CHOICE']).optional(),
});
=======
  selectedOptionLabels: z.array(z.string().trim().min(1).max(8)).max(32),
});

export const listQuestionsQuerySchema = z.object({
  search: z.string().trim().max(300).optional(),
  topicId: z.string().uuid().optional(),
  questionType: z.enum(['SINGLE_CHOICE', 'MULTIPLE_CHOICE']).optional(),
  dayMin: z.coerce.number().int().positive().optional(),
  dayMax: z.coerce.number().int().positive().optional(),
}).refine((value) => value.dayMin === undefined || value.dayMax === undefined || value.dayMin <= value.dayMax, {
  message: 'dayMin cannot be greater than dayMax',
});
>>>>>>> origin/main
