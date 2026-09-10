import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
<<<<<<< HEAD
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
=======
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
>>>>>>> origin/main
  PASSING_SCORE: z.coerce.number().int().min(0).max(1000).default(825),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
<<<<<<< HEAD
  // eslint-disable-next-line no-console
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Environment validation failed. Check your .env file against .env.example.');
}

export const env = parsed.data;
=======
  console.error(JSON.stringify({
    level: 'error',
    message: 'Invalid environment configuration',
    details: parsed.error.flatten().fieldErrors,
  }));
  throw new Error('Environment validation failed. Check your .env file against .env.example.');
}

export const env = parsed.data;
>>>>>>> origin/main
