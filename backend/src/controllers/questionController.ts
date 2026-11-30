import { Request, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { questionService } from '../services/questionService';
import { listQuestionsQuerySchema, updateQuestionSchema, uuidSchema } from '../validators/examValidators';

export const questionController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = listQuestionsQuerySchema.parse(req.query);
    res.json({ success: true, data: await questionService.listQuestions(query) });
  }),
  summary: asyncHandler(async (_req: Request, res: Response) => {
    res.json({ success: true, data: await questionService.summary() });
  }),
  update: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    const body = updateQuestionSchema.parse(req.body);
    res.json({ success: true, data: await questionService.updateQuestion(id, body) });
  }),
  getById: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    res.json({ success: true, data: await questionService.getQuestion(id) });
  }),
  listByTopic: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    res.json({ success: true, data: await questionService.listQuestionsByTopic(id) });
  }),
};
