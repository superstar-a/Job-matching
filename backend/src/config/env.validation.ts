export interface ValidatedEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DATABASE_URL: string;
  REDIS_URL: string;
  CORS_ORIGIN: string;
}

const ALLOWED_ENVS = new Set(['development', 'test', 'production']);

/**
 * Validates required environment variables at startup (fail-fast).
 */
export function validateEnv(config: Record<string, unknown>): ValidatedEnv {
  const nodeEnv = String(config.NODE_ENV ?? 'development');
  if (!ALLOWED_ENVS.has(nodeEnv)) {
    throw new Error(`Invalid NODE_ENV="${nodeEnv}". Expected development | test | production.`);
  }

  const port = Number(config.PORT ?? 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid PORT="${String(config.PORT)}". Expected integer 1..65535.`);
  }

  const databaseUrl = String(config.DATABASE_URL ?? '').trim();
  if (!databaseUrl.startsWith('postgresql://') && !databaseUrl.startsWith('postgres://')) {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection string (postgresql://...).');
  }

  const redisUrl = String(config.REDIS_URL ?? '').trim();
  if (!redisUrl.startsWith('redis://') && !redisUrl.startsWith('rediss://')) {
    throw new Error('REDIS_URL must be a valid Redis connection string (redis://...).');
  }

  const corsOrigin = String(config.CORS_ORIGIN ?? 'http://localhost:3000').trim();

  return {
    NODE_ENV: nodeEnv as ValidatedEnv['NODE_ENV'],
    PORT: port,
    DATABASE_URL: databaseUrl,
    REDIS_URL: redisUrl,
    CORS_ORIGIN: corsOrigin,
  };
}
