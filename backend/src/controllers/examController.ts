import { Request, Response } from 'express';
<<<<<<< HEAD
import { examService } from '../services/examService';
import { asyncHandler } from '../middleware/asyncHandler';
import { startExamSchema, submitAnswerSchema } from '../validators/examValidators';
=======
import { asyncHandler } from '../middleware/asyncHandler';
import { examService } from '../services/examService';
import { startExamSchema, submitAnswerSchema, uuidSchema } from '../validators/examValidators';
>>>>>>> origin/main

export const examController = {
  start: asyncHandler(async (req: Request, res: Response) => {
    const body = startExamSchema.parse(req.body);
<<<<<<< HEAD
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
=======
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
      data: await examService.submitAnswer(examId, attemptQuestionId, body.selectedOptionLabels),
    });
  }),
  finish: asyncHandler(async (req: Request, res: Response) => {
    const id = uuidSchema.parse(req.params.id);
    res.json({ success: true, data: await examService.finishExam(id) });
>>>>>>> origin/main
  }),
};
