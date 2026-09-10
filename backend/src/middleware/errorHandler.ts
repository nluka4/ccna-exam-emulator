import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError, ApiError } from '../types/api';
<<<<<<< HEAD

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, req: Request, res: Response, next: NextFunction) {
  if (err instanceof ZodError) {
    const body: ApiError = {
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Request validation failed', details: err.flatten() },
=======
import { logger } from '../config/logger';

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ZodError) {
    const body: ApiError = {
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: err.flatten(),
      },
>>>>>>> origin/main
    };
    return res.status(422).json(body);
  }

  if (err instanceof AppError) {
    const body: ApiError = {
      success: false,
<<<<<<< HEAD
      error: { code: err.code, message: err.message, details: err.details },
=======
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
>>>>>>> origin/main
    };
    return res.status(err.statusCode).json(body);
  }

<<<<<<< HEAD
  // eslint-disable-next-line no-console
  console.error('[unhandled error]', err);
=======
  logger.error('Unhandled request error', {
    method: req.method,
    path: req.originalUrl,
    error: err instanceof Error ? err.message : String(err),
  });
>>>>>>> origin/main
  const body: ApiError = {
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
  };
  return res.status(500).json(body);
}

export function notFoundHandler(req: Request, res: Response) {
  const body: ApiError = {
    success: false,
    error: { code: 'ROUTE_NOT_FOUND', message: `No route matches ${req.method} ${req.path}` },
  };
  res.status(404).json(body);
<<<<<<< HEAD
}
=======
}
>>>>>>> origin/main
