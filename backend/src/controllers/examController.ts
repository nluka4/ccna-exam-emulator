import { Request, Response } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { examService } from '../services/examService';
import { sendImageFile } from '../utils/sendImage';
import { attemptImageKindSchema, startExamSchema, submitAnswerSchema, uuidSchema } from '../validators/examValidators';

export const examController = {
  start: asyncHandler(async (req: Request, res: Response) => {
    const body = startExamSchema.parse(req.body);
    res.status(201).json({ success: true, data: await examService.startExam(body) });
  }),
  list: asyncHandler(async (_req: Request, res: Response) => {
    res.json({ success: true, data: await examService.listHistory() });
  }),
  active: asyncHandler(async (_req: Request, res: Response) => {
    res.json({ success: true, data: await examService.getActiveAttempt() });
  }),
  getById: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    res.json({ success: true, data: await examService.getAttempt(id) });
  }),
  submitAnswer: asyncHandler(async (req: Request, res: Response) => {
    const examId = uuidSchema.parse(req.params.examId);
    const attemptQuestionId = uuidSchema.parse(req.params.attemptQuestionId);
    const body = submitAnswerSchema.parse(req.body);
    res.json({
      success: true,
      data: await examService.submitAnswer(examId, attemptQuestionId, body),
    });
  }),
  image: asyncHandler(async (req: Request, res: Response) => {
    const examId = uuidSchema.parse(req.params.examId);
    const attemptQuestionId = uuidSchema.parse(req.params.attemptQuestionId);
    const kind = attemptImageKindSchema.parse(req.params.kind);
    sendImageFile(res, await examService.getAttemptImage(examId, attemptQuestionId, kind));
  }),
  finish: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    res.json({ success: true, data: await examService.finishExam(id) });
  }),
};
