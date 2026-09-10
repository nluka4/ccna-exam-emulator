import { Request, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { importService } from '../services/importService';
import { AppError } from '../types/api';

export const importController = {
  importQuestions: asyncHandler(async (req: Request, res: Response) => {
    if (!req.file) throw new AppError('FILE_REQUIRED', 'Upload a CSV file using the "file" field', 400);
    const validation = importService.parseAndValidate(req.file.buffer.toString('utf-8'));
    const summary = await importService.importValidRows(req.file.originalname, validation);
    res.status(201).json({ success: true, data: summary });
  }),
};
