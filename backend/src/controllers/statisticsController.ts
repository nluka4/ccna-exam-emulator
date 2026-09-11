import { Request, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { statisticsService } from '../services/statisticsService';

export const statisticsController = {
  overview: asyncHandler(async (_req: Request, res: Response) => {
    res.json({ success: true, data: await statisticsService.getOverview() });
  }),
  history: asyncHandler(async (_req: Request, res: Response) => {
    res.json({ success: true, data: await statisticsService.getHistorySeries() });
  }),
};
