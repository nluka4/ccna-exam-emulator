import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import topicRoutes from './routes/topicRoutes';
import questionRoutes from './routes/questionRoutes';
import importRoutes from './routes/importRoutes';
import examRoutes from './routes/examRoutes';
import statisticsRoutes from './routes/statisticsRoutes';
import mockExamRoutes from './routes/mockExamRoutes';
import labRoutes from './routes/labRoutes';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: env.CORS_ORIGIN }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(requestLogger);

  app.get('/health', (_req, res) => res.json({ success: true, data: { status: 'ok' } }));
  app.use('/api/topics', topicRoutes);
  app.use('/api/questions', questionRoutes);
  app.use('/api/import', importRoutes);
  app.use('/api/exams', examRoutes);
  app.use('/api/statistics', statisticsRoutes);
  app.use('/api/mock-exams', mockExamRoutes);
  app.use('/api/labs', labRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
