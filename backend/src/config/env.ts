import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  PASSING_SCORE: z.coerce.number().int().min(0).max(1000).default(825),
});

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
