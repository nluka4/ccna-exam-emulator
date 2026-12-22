import { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { asyncHandler } from '../middleware/asyncHandler';
import { MOCK_MAX_QUESTIONS, mockExamService } from '../services/mock/mockExamService';
import { submitAnswerSchema, uuidSchema } from '../validators/examValidators';

export const questionCountSchema = z.coerce.number().int().min(1).max(MOCK_MAX_QUESTIONS);
const labCountSchema = z.coerce.number().int().min(0).max(100);
const fits = (value: { questionCount: number; labCount?: number }) => (value.labCount ?? 0) <= value.questionCount;
const startMockSchema = z.object({ questionCount: questionCountSchema, labCount: labCountSchema.optional() }).strict().refine(fits, { message: 'labCount cannot exceed questionCount', path: ['labCount'] });
const positionSchema = z.coerce.number().int().min(1).max(MOCK_MAX_QUESTIONS);
const advanceSchema = z.object({
  fromPosition: positionSchema,
  answer: submitAnswerSchema.optional(),
}).strict();

export const mockExamController = {
  availability: asyncHandler(async (req: Request, res: Response) => {
    const questionCount = questionCountSchema.parse(req.query.questionCount ?? env.MOCK_EXAM_DEFAULT_QUESTIONS);
    res.json({ success: true, data: await mockExamService.availability(questionCount, req.query.labCount === undefined ? undefined : labCountSchema.parse(req.query.labCount)) });
  }),
  start: asyncHandler(async (req: Request, res: Response) => {
    const body = startMockSchema.parse(req.body);
    res.status(201).json({ success: true, data: await mockExamService.start(body.questionCount, body.labCount) });
  }),
  active: asyncHandler(async (_req: Request, res: Response) => {
    res.json({ success: true, data: await mockExamService.getActive() });
  }),
  state: asyncHandler(async (req: Request, res: Response) => {
    res.json({ success: true, data: await mockExamService.getState(uuidSchema.parse(req.params.id)) });
  }),
  answer: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    const position = positionSchema.parse(req.params.position);
    const body = submitAnswerSchema.parse(req.body);
    res.json({ success: true, data: await mockExamService.saveAnswer(id, position, body) });
  }),
  advance: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    const body = advanceSchema.parse(req.body);
    res.json({ success: true, data: await mockExamService.advance(id, body.fromPosition, body.answer) });
  }),
  submit: asyncHandler(async (req: Request, res: Response) => {
    res.json({ success: true, data: await mockExamService.submit(uuidSchema.parse(req.params.id)) });
  }),
};
