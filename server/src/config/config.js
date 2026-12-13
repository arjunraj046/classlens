import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

// Load .env from the project root (local dev). In Docker, variables come from
// docker-compose's env_file instead, and a missing .env file is fine.
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
dotenv.config({ path: path.join(projectRoot, '.env'), quiet: true });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  GEMINI_API_KEY: z.string({ error: 'is required' }),
  GEMINI_MODEL: z.string({ error: 'is required' }),
  // Used for the last retries when GEMINI_MODEL is overloaded ("high demand").
  GEMINI_FALLBACK_MODEL: z.string().optional(),
  // Required: the server refuses to start without a password, so it can never run open.
  APP_PASSWORD: z.string({ error: 'is required' }),
  // Signs the login tokens (JWT). Long and random, so tokens can't be forged.
  JWT_SECRET: z.string({ error: 'is required' }).min(32, 'must be at least 32 characters'),
  MAX_UPLOAD_MB: z.coerce.number().positive().default(1000),
  MONGODB_URI: z.string().optional(),
});

// Treat empty values (e.g. "MONGODB_URI=" copied from .env.example) as unset.
const rawEnv = Object.fromEntries(
  Object.entries(process.env).filter(([, value]) => value !== ''),
);

const result = envSchema.safeParse(rawEnv);

if (!result.success) {
  // Only print variable names and messages, never values.
  console.error('Invalid environment configuration:');
  for (const issue of result.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const CONFIG = Object.freeze(result.data);
