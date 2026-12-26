import { Request, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { statisticsService } from '../services/statisticsService';
import { statisticsQuerySchema } from '../validators/examValidators';

export const statisticsController = {
  overview: asyncHandler(async (req: Request, res: Response) => {
    res.json({ success: true, data: await statisticsService.getOverview(statisticsQuerySchema.parse(req.query).mode) });
  }),
  history: asyncHandler(async (req: Request, res: Response) => {
    res.json({ success: true, data: await statisticsService.getHistorySeries(statisticsQuerySchema.parse(req.query).mode) });
  }),
};
