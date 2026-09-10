import { Request, Response } from 'express';
import { questionService } from '../services/questionService';
import { asyncHandler } from '../middleware/asyncHandler';
import { listQuestionsQuerySchema } from '../validators/examValidators';

export const questionController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = listQuestionsQuerySchema.parse(req.query);
    const data = await questionService.listQuestions(query);
    res.json({ success: true, data });
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const data = await questionService.getQuestion(req.params.id);
    res.json({ success: true, data });
  }),

  listByTopic: asyncHandler(async (req: Request, res: Response) => {
    const data = await questionService.listQuestionsByTopic(req.params.id);
    res.json({ success: true, data });
  }),
};
