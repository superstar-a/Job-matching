import { vi } from 'vitest';
import { fetchBackendHealth } from './healthApi';

describe('fetchBackendHealth', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns parsed JSON when response is ok', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'ok', service: 'job-matching-backend' }),
    } as Response);

    const result = await fetchBackendHealth();
    expect(result).toEqual({ status: 'ok', service: 'job-matching-backend' });
  });

  it('throws error when response status is not ok', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 503,
    } as Response);

    await expect(fetchBackendHealth()).rejects.toThrow('Health check failed with status 503');
  });
});
