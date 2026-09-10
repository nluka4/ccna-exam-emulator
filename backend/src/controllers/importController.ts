import { Request, Response } from 'express';
<<<<<<< HEAD
import { importService } from '../services/importService';
import { asyncHandler } from '../middleware/asyncHandler';
=======
import { asyncHandler } from '../middleware/asyncHandler';
import { importService } from '../services/importService';
>>>>>>> origin/main
import { AppError } from '../types/api';

export const importController = {
  importQuestions: asyncHandler(async (req: Request, res: Response) => {
<<<<<<< HEAD
    if (!req.file) {
      throw new AppError('FILE_REQUIRED', 'A CSV file must be uploaded as "file"', 400);
    }
    const csvContent = req.file.buffer.toString('utf-8');
    const results = importService.parseAndValidate(csvContent);
    const summary = await importService.importValidRows(req.file.originalname, results);
=======
    if (!req.file) throw new AppError('FILE_REQUIRED', 'Upload a CSV file using the "file" field', 400);
    const validation = importService.parseAndValidate(req.file.buffer.toString('utf-8'));
    const summary = await importService.importValidRows(req.file.originalname, validation);
>>>>>>> origin/main
    res.status(201).json({ success: true, data: summary });
  }),
};
