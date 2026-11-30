import { Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { asyncHandler } from '../middleware/asyncHandler';
import { MOCK_MAX_QUESTIONS, mockExamService } from '../services/mock/mockExamService';

export const questionCountSchema = z.coerce.number().int().min(1).max(MOCK_MAX_QUESTIONS);

export const mockExamController = {
  availability: asyncHandler(async (req: Request, res: Response) => {
    const questionCount = questionCountSchema.parse(req.query.questionCount ?? env.MOCK_EXAM_DEFAULT_QUESTIONS);
    res.json({ success: true, data: await mockExamService.availability(questionCount) });
  }),
};
