import { Request, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { questionService } from '../services/questionService';
import { sendImageFile } from '../utils/sendImage';
import { listQuestionsQuerySchema, questionImageKindSchema, updateQuestionSchema, uuidSchema } from '../validators/examValidators';

export const questionController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = listQuestionsQuerySchema.parse(req.query);
    res.json({ success: true, data: await questionService.listQuestions(query) });
  }),
  image: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    const kind = questionImageKindSchema.parse(req.params.kind);
    sendImageFile(res, await questionService.getQuestionImage(id, kind));
  }),
  approveExhibit: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    const useQuestionImage = req.body?.useQuestionImage === true || req.body?.useQuestionImage === 'true';
    res.json({ success: true, data: await questionService.approveExhibit(id, { file: req.file?.buffer, useQuestionImage }) });
  }),
  revokeExhibit: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    res.json({ success: true, data: await questionService.revokeExhibit(id) });
  }),
  assignTopics: asyncHandler(async (_req: Request, res: Response) => {
    res.json({ success: true, data: await questionService.assignTopics() });
  }),
  summary: asyncHandler(async (_req: Request, res: Response) => {
    res.json({ success: true, data: await questionService.summary() });
  }),
  update: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    const body = updateQuestionSchema.parse(req.body);
    res.json({ success: true, data: await questionService.updateQuestion(id, body) });
  }),
  getById: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    res.json({ success: true, data: await questionService.getQuestion(id) });
  }),
  listByTopic: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    res.json({ success: true, data: await questionService.listQuestionsByTopic(id) });
  }),
};
