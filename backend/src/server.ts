import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { prisma } from './config/prisma';

const app = createApp();
const server = app.listen(env.PORT, () => {
  logger.info('CCNA Exam Simulator backend started', { port: env.PORT, environment: env.NODE_ENV });
});

async function shutdown(signal: string) {
  logger.info('Shutting down', { signal });
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
