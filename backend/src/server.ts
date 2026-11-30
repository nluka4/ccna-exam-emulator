import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './config/prisma';
import { startExpirySweeper } from './services/mock/mockExamService';

const app = createApp();
const server = app.listen(env.PORT, () => {
  logger.info('CCNA Exam Simulator backend started', { port: env.PORT, environment: env.NODE_ENV, dataDir: env.APP_DATA_DIR });
});
// Timed mock exams are finalized server-side even if no browser is open at the deadline.
const expirySweeper = startExpirySweeper();

async function shutdown(signal: string) {
  logger.info('Shutting down', { signal });
  clearInterval(expirySweeper);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
