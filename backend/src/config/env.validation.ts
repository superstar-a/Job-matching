export interface ValidatedEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DATABASE_URL: string;
  REDIS_URL: string;
  CORS_ORIGIN: string;
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  JWT_ACCESS_EXPIRES_IN: string;
  JWT_REFRESH_EXPIRES_IN: string;
  AI_SERVICE_URL: string;
  INTERNAL_API_KEY: string;
  STORAGE_ENDPOINT: string;
  STORAGE_ACCESS_KEY: string;
  STORAGE_SECRET_KEY: string;
  STORAGE_BUCKET_CVS: string;
  CRAWLER_AUTO_ENABLED: boolean;
  CRAWLER_CRON: string;
  CRAWLER_SOURCE: string;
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

  const jwtAccessSecret = String(
    config.JWT_ACCESS_SECRET ??
      (nodeEnv === 'production' ? '' : 'local_dev_access_secret_minimum_32_characters'),
  ).trim();
  if (jwtAccessSecret.length < 16) {
    throw new Error('JWT_ACCESS_SECRET must be at least 16 characters.');
  }

  const jwtRefreshSecret = String(
    config.JWT_REFRESH_SECRET ??
      (nodeEnv === 'production' ? '' : 'local_dev_refresh_secret_minimum_32_characters'),
  ).trim();
  if (jwtRefreshSecret.length < 16) {
    throw new Error('JWT_REFRESH_SECRET must be at least 16 characters.');
  }

  return {
    NODE_ENV: nodeEnv as ValidatedEnv['NODE_ENV'],
    PORT: port,
    DATABASE_URL: databaseUrl,
    REDIS_URL: redisUrl,
    CORS_ORIGIN: String(config.CORS_ORIGIN ?? 'http://localhost:3000').trim(),
    JWT_ACCESS_SECRET: jwtAccessSecret,
    JWT_REFRESH_SECRET: jwtRefreshSecret,
    JWT_ACCESS_EXPIRES_IN: String(config.JWT_ACCESS_EXPIRES_IN ?? '15m').trim(),
    JWT_REFRESH_EXPIRES_IN: String(config.JWT_REFRESH_EXPIRES_IN ?? '7d').trim(),
    AI_SERVICE_URL: String(config.AI_SERVICE_URL ?? 'http://localhost:8000').trim(),
    INTERNAL_API_KEY: String(config.INTERNAL_API_KEY ?? 'dev-internal-api-key').trim(),
    STORAGE_ENDPOINT: String(config.STORAGE_ENDPOINT ?? 'http://localhost:9000').trim(),
    STORAGE_ACCESS_KEY: String(config.STORAGE_ACCESS_KEY ?? 'rustfsadmin').trim(),
    STORAGE_SECRET_KEY: String(config.STORAGE_SECRET_KEY ?? 'rustfs_local_secret').trim(),
    STORAGE_BUCKET_CVS: String(config.STORAGE_BUCKET_CVS ?? 'job-matching-cvs').trim(),
    CRAWLER_AUTO_ENABLED: String(config.CRAWLER_AUTO_ENABLED ?? 'true').toLowerCase() === 'true',
    CRAWLER_CRON: String(config.CRAWLER_CRON ?? '0 */6 * * *').trim(),
    CRAWLER_SOURCE: String(config.CRAWLER_SOURCE ?? 'remotive').trim(),
  };
}
