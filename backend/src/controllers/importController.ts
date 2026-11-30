import { Request, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { importService } from '../services/importService';
import { archiveImportService } from '../services/archive/archiveImportService';
import { AppError } from '../types/api';

function tokenParam(req: Request): string {
  return String(req.params.token ?? '');
}

export const importController = {
  previewArchive: asyncHandler(async (req: Request, res: Response) => {
    if (!req.file) throw new AppError('FILE_REQUIRED', 'Upload a ZIP archive using the "file" field', 400);
    const preview = await archiveImportService.preview(req.file.path, req.file.originalname);
    res.status(201).json({ success: true, data: preview });
  }),
  getArchivePreview: asyncHandler(async (req: Request, res: Response) => {
    res.json({ success: true, data: await archiveImportService.getPreview(tokenParam(req)) });
  }),
  commitArchive: asyncHandler(async (req: Request, res: Response) => {
    res.status(201).json({ success: true, data: await archiveImportService.commit(tokenParam(req)) });
  }),
  discardArchive: asyncHandler(async (req: Request, res: Response) => {
    res.json({ success: true, data: archiveImportService.discard(tokenParam(req)) });
  }),
  importQuestions: asyncHandler(async (req: Request, res: Response) => {
    if (!req.file) throw new AppError('FILE_REQUIRED', 'Upload a CSV file using the "file" field', 400);
    const validation = importService.parseAndValidate(req.file.buffer.toString('utf-8'));
    const summary = await importService.importValidRows(req.file.originalname, validation);
    res.status(201).json({ success: true, data: summary });
  }),
};
