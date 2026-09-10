import { Request, Response } from 'express';
import { statisticsService } from '../services/statisticsService';
import { asyncHandler } from '../middleware/asyncHandler';

export const statisticsController = {
  overview: asyncHandler(async (req: Request, res: Response) => {
    const data = await statisticsService.getOverview();
    res.json({ success: true, data });
  }),

  history: asyncHandler(async (req: Request, res: Response) => {
    const data = await statisticsService.getHistorySeries();
    res.json({ success: true, data });
  }),
};
