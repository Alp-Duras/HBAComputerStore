import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/** The backend package root; relative paths in the environment resolve against it. */
export const BACKEND_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  // A container sets 0.0.0.0 so its port mapping can reach the server (ADR-037).
  HOST: z.string().min(1).default('localhost'),
  // Built frontend to serve on the same origin; unset in development, where Vite serves it.
  STATIC_DIR: z.string().min(1).optional(),
  APP_DB_PATH: z.string().min(1).default('./web-app-database/app.db'),
  CATALOG_DB_PATH: z.string().min(1).default('./product-database/pcparts.db'),
  APP_ORIGIN: z.url().default('http://localhost:5173'),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  PAYMENT_DENY_EVERY_N: z.coerce.number().int().min(0).max(1000).default(3),
  LOW_STOCK_THRESHOLD: z.coerce.number().int().min(0).max(1000).default(5),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export interface Config {
  readonly nodeEnv: 'development' | 'test' | 'production';
  readonly port: number;
  readonly host: string;
  /** Absolute path of the built frontend, or null when the backend serves only `/api`. */
  readonly staticDir: string | null;
  readonly appDbPath: string;
  readonly catalogDbPath: string;
  readonly appOrigin: string;
  readonly sessionTtlDays: number;
  /** Simulated payments: decline every Nth authorization; 0 disables the rule. */
  readonly paymentDenyEveryN: number;
  readonly lowStockThreshold: number;
  readonly logLevel: string;
}

export class ConfigError extends Error {}

/** Parses and validates the environment. Throws ConfigError with a readable list of problems. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new ConfigError(`Invalid backend configuration:\n${lines.join('\n')}`);
  }
  const e = parsed.data;
  return Object.freeze({
    nodeEnv: e.NODE_ENV,
    port: e.PORT,
    host: e.HOST,
    staticDir: e.STATIC_DIR ? path.resolve(BACKEND_ROOT, e.STATIC_DIR) : null,
    appDbPath: path.resolve(BACKEND_ROOT, e.APP_DB_PATH),
    catalogDbPath: path.resolve(BACKEND_ROOT, e.CATALOG_DB_PATH),
    appOrigin: e.APP_ORIGIN.replace(/\/$/, ''),
    sessionTtlDays: e.SESSION_TTL_DAYS,
    paymentDenyEveryN: e.PAYMENT_DENY_EVERY_N,
    lowStockThreshold: e.LOW_STOCK_THRESHOLD,
    logLevel: e.LOG_LEVEL,
  });
}

/** Default database paths for scripts that do not need the full config. */
export function databasePathsFromEnv(env: NodeJS.ProcessEnv = process.env): {
  appDbPath: string;
  catalogDbPath: string;
} {
  return {
    appDbPath: path.resolve(BACKEND_ROOT, env.APP_DB_PATH ?? './web-app-database/app.db'),
    catalogDbPath: path.resolve(BACKEND_ROOT, env.CATALOG_DB_PATH ?? './product-database/pcparts.db'),
  };
}
