import { z } from 'zod';
import { networkInterfaces } from 'node:os';

const envSchema = z.object({
  DATABASE_URL:              z.string().min(1),
  SUPABASE_URL:              z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  PORT:                      z.coerce.number().default(3000),
  NODE_ENV:                  z.enum(['development', 'production', 'test']).default('development'),
  // SMTP (optional)
  SMTP_HOST:   z.string().optional(),
  SMTP_PORT:   z.coerce.number().default(587),
  SMTP_SECURE: z.string().optional(),
  SMTP_USER:   z.string().optional(),
  SMTP_PASS:   z.string().optional(),
  SMTP_FROM:   z.string().default('Restaurant OS <no-reply@restaurant-os.app>'),
  // AI (optional)
  ANTHROPIC_API_KEY: z.string().optional(),
  GEMINI_API_KEY:    z.string().optional(),
  // Redis (optional)
  REDIS_URL: z.string().optional(),
  // Test-only JWT secret — HS256 token minting for integration tests only
  JWT_TEST_SECRET: z.string().min(32).optional(),
  // CORS
  ALLOWED_ORIGINS: z.string()
    .default('http://localhost:3001,http://127.0.0.1:3001')
    .transform(s => s.split(',').map(o => o.trim()).filter(Boolean)),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (parsed.data.JWT_TEST_SECRET && parsed.data.NODE_ENV === 'production') {
  console.error('[config] FATAL: JWT_TEST_SECRET must not be set in production.');
  process.exit(1);
}

export const config = parsed.data;

const lanIPv4Addresses = new Set(
  Object.values(networkInterfaces())
    .flatMap((interfaces) => interfaces ?? [])
    .filter(({ family, internal, address }) =>
      family === 'IPv4' &&
      !internal &&
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address)
    )
    .map(({ address }) => address),
);

export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  if (config.ALLOWED_ORIGINS.includes(origin)) return true;

  try {
    const url = new URL(origin);
    return url.origin === origin &&
      url.protocol === 'http:' &&
      url.port === '3001' &&
      lanIPv4Addresses.has(url.hostname);
  } catch {
    return false;
  }
}
