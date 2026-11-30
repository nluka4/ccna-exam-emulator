import { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { AppError, ApiError } from '../types/api';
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
    };
    return res.status(422).json(body);
  }

  if (err instanceof MulterError) {
    const body: ApiError = {
      success: false,
      error: {
        code: err.code === 'LIMIT_FILE_SIZE' ? 'FILE_TOO_LARGE' : 'UPLOAD_ERROR',
        message: err.code === 'LIMIT_FILE_SIZE' ? 'The uploaded file is larger than the allowed limit' : err.message,
      },
    };
    return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json(body);
  }

  if (err instanceof AppError) {
    const body: ApiError = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    };
    return res.status(err.statusCode).json(body);
  }

  logger.error('Unhandled request error', {
    method: req.method,
    path: req.originalUrl,
    error: err instanceof Error ? err.message : String(err),
  });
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
}
