import { createApp } from './app';
import { env } from './config/env';
<<<<<<< HEAD
import { prisma } from './config/prisma';

const app = createApp();

const server = app.listen(env.PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`CCNA Exam Simulator backend listening on port ${env.PORT} (${env.NODE_ENV})`);
});

async function shutdown(signal: string) {
  // eslint-disable-next-line no-console
  console.log(`Received ${signal}, shutting down gracefully...`);
=======
import { logger } from './config/logger';
import { prisma } from './config/prisma';

const app = createApp();
const server = app.listen(env.PORT, () => {
  logger.info('CCNA Exam Simulator backend started', { port: env.PORT, environment: env.NODE_ENV });
});

async function shutdown(signal: string) {
  logger.info('Shutting down', { signal });
>>>>>>> origin/main
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

<<<<<<< HEAD
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
=======
process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
>>>>>>> origin/main
