import { Request, Response } from 'express';
import { examService } from '../services/examService';
import { asyncHandler } from '../middleware/asyncHandler';
import { startExamSchema, submitAnswerSchema } from '../validators/examValidators';

export const examController = {
  start: asyncHandler(async (req: Request, res: Response) => {
    const body = startExamSchema.parse(req.body);
    const data = await examService.startExam(body);
    res.status(201).json({ success: true, data });
  }),

  list: asyncHandler(async (req: Request, res: Response) => {
    const data = await examService.listHistory();
    res.json({ success: true, data });
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const data = await examService.getAttempt(req.params.id);
    res.json({ success: true, data });
  }),

  submitAnswer: asyncHandler(async (req: Request, res: Response) => {
    const body = submitAnswerSchema.parse(req.body);
    const data = await examService.submitAnswer(req.params.examId, req.params.attemptQuestionId, body.selectedOptionLabels);
    res.json({ success: true, data });
  }),

  finish: asyncHandler(async (req: Request, res: Response) => {
    const data = await examService.finishExam(req.params.id);
    res.json({ success: true, data });
  }),
};
