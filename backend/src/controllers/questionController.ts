import { Request, Response } from 'express';
<<<<<<< HEAD
import { questionService } from '../services/questionService';
import { asyncHandler } from '../middleware/asyncHandler';
import { listQuestionsQuerySchema } from '../validators/examValidators';
=======
import { asyncHandler } from '../middleware/asyncHandler';
import { questionService } from '../services/questionService';
import { listQuestionsQuerySchema, uuidSchema } from '../validators/examValidators';
>>>>>>> origin/main

export const questionController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = listQuestionsQuerySchema.parse(req.query);
<<<<<<< HEAD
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
=======
    res.json({ success: true, data: await questionService.listQuestions(query) });
  }),
  getById: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    res.json({ success: true, data: await questionService.getQuestion(id) });
  }),
  listByTopic: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    res.json({ success: true, data: await questionService.listQuestionsByTopic(id) });
>>>>>>> origin/main
  }),
};
