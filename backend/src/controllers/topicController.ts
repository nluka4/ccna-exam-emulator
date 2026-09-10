import { Request, Response } from 'express';
import { topicService } from '../services/topicService';
import { asyncHandler } from '../middleware/asyncHandler';

export const topicController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const data = await topicService.listTopics();
    res.json({ success: true, data });
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const data = await topicService.getTopic(req.params.id);
    res.json({ success: true, data });
  }),
};
