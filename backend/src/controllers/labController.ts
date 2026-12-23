import { Request, Response } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/asyncHandler';
import { labService } from '../services/labs/labService';
import { uuidSchema } from '../validators/examValidators';

const labId = z.string().regex(/^[a-z0-9-]{1,80}$/);
const startSchema = z.object({ fresh: z.boolean().optional(), timeLimitMinutes: z.number().int().min(1).max(180).optional() }).strict();
const runSchema = z.object({ requestId: z.string().uuid(), revision: z.number().int().min(0), device: z.string().max(40), lines: z.array(z.string().max(500)).min(1).max(60) }).strict();
const assistSchema = z.object({ device: z.string().max(40), line: z.string().max(500), kind: z.enum(['help', 'complete']) }).strict();
const hintSchema = z.object({ task: z.string().max(40) }).strict();
const send = (res: Response, data: unknown, status = 200) => res.status(status).json({ success: true, data });

export const labController = {
  catalog: asyncHandler(async (_req: Request, res: Response) => { send(res, await labService.catalog()); }),
  history: asyncHandler(async (req: Request, res: Response) => { send(res, await labService.history(labId.parse(req.params.labId))); }),
  start: asyncHandler(async (req: Request, res: Response) => { send(res, await labService.start(labId.parse(req.params.labId), startSchema.parse(req.body ?? {})), 201); }),
  get: asyncHandler(async (req: Request, res: Response) => { send(res, await labService.get(uuidSchema.parse(req.params.id))); }),
  run: asyncHandler(async (req: Request, res: Response) => { send(res, await labService.run(uuidSchema.parse(req.params.id), runSchema.parse(req.body))); }),
  assist: asyncHandler(async (req: Request, res: Response) => { send(res, await labService.assist(uuidSchema.parse(req.params.id), assistSchema.parse(req.body))); }),
  check: asyncHandler(async (req: Request, res: Response) => { send(res, await labService.check(uuidSchema.parse(req.params.id))); }),
  hint: asyncHandler(async (req: Request, res: Response) => { send(res, await labService.hint(uuidSchema.parse(req.params.id), hintSchema.parse(req.body).task)); }),
  reset: asyncHandler(async (req: Request, res: Response) => { send(res, await labService.reset(uuidSchema.parse(req.params.id))); }),
  submit: asyncHandler(async (req: Request, res: Response) => { send(res, await labService.submit(uuidSchema.parse(req.params.id))); }),
};
