import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z
    .union([z.string(), z.number()])
    .default(5050)
    .transform((val) => {
      const trimmed = String(val).trim();
      if (!trimmed) return 5050;
      return /^\d+$/.test(trimmed) ? Number(trimmed) : trimmed;
    }),
  DATABASE_URL: z.string().trim().default(''),
  USE_IN_MEMORY_DB_FALLBACK: z
    .string()
    .default('true')
    .transform((v) => v === 'true'),
  AUTO_SEED_DEMO_DATA: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  JWT_ACCESS_SECRET: z.string().min(10).default('odg_super_secret_access_key_change_in_production_2026'),
  JWT_REFRESH_SECRET: z.string().min(10).default('odg_super_secret_refresh_key_change_in_production_2026'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  DEFAULT_CURRENCY_CODE: z.string().default('GHS'),
  DEFAULT_CURRENCY_SYMBOL: z.string().default('₵'),
  DEFAULT_TIMEZONE: z.string().default('UTC'),
  HUBTEL_CLIENT_ID: z.string().trim().default(''),
  HUBTEL_CLIENT_SECRET: z.string().trim().default(''),
  HUBTEL_SENDER_ID: z.string().trim().max(11).default('ODGHub'),
  HUBTEL_SMS_MODE: z.enum(['auto', 'live', 'sandbox']).default('auto'),
  HUBTEL_SMS_BASE_URL: z.string().trim().default('https://sms.hubtel.com/v1/messages'),
});

export const env = envSchema.parse(process.env);
