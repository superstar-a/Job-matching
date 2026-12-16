import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  const validConfig = {
    NODE_ENV: 'test',
    PORT: '4000',
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/job_matching',
    REDIS_URL: 'redis://localhost:6379',
    CORS_ORIGIN: 'http://localhost:3000',
    JWT_ACCESS_SECRET: 'test_access_secret_min_32_characters_long',
    JWT_REFRESH_SECRET: 'test_refresh_secret_min_32_characters_long',
  };

  it('returns parsed config when all required env variables are valid', () => {
    const result = validateEnv(validConfig);
    expect(result).toMatchObject({
      NODE_ENV: 'test',
      PORT: 4000,
      DATABASE_URL: 'postgresql://user:pass@localhost:5432/job_matching',
      REDIS_URL: 'redis://localhost:6379',
      JWT_ACCESS_EXPIRES_IN: '15m',
      JWT_REFRESH_EXPIRES_IN: '7d',
    });
  });

  it('throws when NODE_ENV is invalid', () => {
    expect(() => validateEnv({ ...validConfig, NODE_ENV: 'staging' })).toThrow('Invalid NODE_ENV');
  });

  it('throws when PORT is out of range', () => {
    expect(() => validateEnv({ ...validConfig, PORT: '70000' })).toThrow('Invalid PORT');
  });

  it('throws when DATABASE_URL is not PostgreSQL', () => {
    expect(() =>
      validateEnv({ ...validConfig, DATABASE_URL: 'mysql://root@localhost:3306/db' }),
    ).toThrow('DATABASE_URL must be a valid PostgreSQL connection string');
  });

  it('throws when REDIS_URL is invalid', () => {
    expect(() => validateEnv({ ...validConfig, REDIS_URL: 'http://localhost:6379' })).toThrow(
      'REDIS_URL must be a valid Redis connection string',
    );
  });

  it('throws when JWT secrets are too short in production', () => {
    expect(() =>
      validateEnv({ ...validConfig, NODE_ENV: 'production', JWT_ACCESS_SECRET: 'short' }),
    ).toThrow('JWT_ACCESS_SECRET');
    expect(() =>
      validateEnv({ ...validConfig, NODE_ENV: 'production', JWT_REFRESH_SECRET: 'short' }),
    ).toThrow('JWT_REFRESH_SECRET');
  });
});
