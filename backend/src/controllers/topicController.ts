import { Request, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { topicService } from '../services/topicService';
import { uuidSchema } from '../validators/examValidators';

export const topicController = {
  list: asyncHandler(async (_req: Request, res: Response) => {
    res.json({ success: true, data: await topicService.listTopics() });
  }),
  getById: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    res.json({ success: true, data: await topicService.getTopic(id) });
  }),
};
