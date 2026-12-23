import os from 'os';
import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  PASSING_SCORE: z.coerce.number().int().min(0).max(1000).default(825),
  /** Imported CSVs and PNGs live here, outside the Git working tree. */
  APP_DATA_DIR: z.string().min(1).default(defaultDataDir()),
  MAX_ARCHIVE_UPLOAD_MB: z.coerce.number().int().positive().max(4096).default(1024),
  MOCK_EXAM_MINUTES: z.coerce.number().int().positive().max(600).default(120),
  MOCK_EXAM_DEFAULT_QUESTIONS: z.coerce.number().int().positive().max(500).default(75),
  /** Interactive labs included in the default mock; shorter mocks use fewer. */
  MOCK_EXAM_DEFAULT_LABS: z.coerce.number().int().min(0).max(50).default(4),
});

function defaultDataDir(): string {
  const base = process.platform === 'win32'
    ? process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local')
    : process.env.XDG_DATA_HOME ?? path.join(os.homedir(), '.local', 'share');
  return path.join(base, 'ccna-exam-simulator');
}

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(JSON.stringify({
    level: 'error',
    message: 'Invalid environment configuration',
    details: parsed.error.flatten().fieldErrors,
  }));
  throw new Error('Environment validation failed. Check your .env file against .env.example.');
}

export const env = parsed.data;
