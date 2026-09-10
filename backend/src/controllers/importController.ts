import { Request, Response } from 'express';
import { importService } from '../services/importService';
import { asyncHandler } from '../middleware/asyncHandler';
import { AppError } from '../types/api';

export const importController = {
  importQuestions: asyncHandler(async (req: Request, res: Response) => {
    if (!req.file) {
      throw new AppError('FILE_REQUIRED', 'A CSV file must be uploaded as "file"', 400);
    }
    const csvContent = req.file.buffer.toString('utf-8');
    const results = importService.parseAndValidate(csvContent);
    const summary = await importService.importValidRows(req.file.originalname, results);
    res.status(201).json({ success: true, data: summary });
  }),
};
