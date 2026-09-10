import { Request, Response } from 'express';
<<<<<<< HEAD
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
=======
import { asyncHandler } from '../middleware/asyncHandler';
import { statisticsService } from '../services/statisticsService';

export const statisticsController = {
  overview: asyncHandler(async (_req: Request, res: Response) => {
    res.json({ success: true, data: await statisticsService.getOverview() });
  }),
  history: asyncHandler(async (_req: Request, res: Response) => {
    res.json({ success: true, data: await statisticsService.getHistorySeries() });
>>>>>>> origin/main
  }),
};
