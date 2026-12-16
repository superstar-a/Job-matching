import { vi } from 'vitest';
import { ApiError, apiRequest, getAccessToken, setAccessToken } from './client';

describe('apiRequest client', () => {
  afterEach(() => {
    setAccessToken(null);
    vi.restoreAllMocks();
  });

  it('attaches Bearer token and unwraps unified success envelope', async () => {
    setAccessToken('jwt_123');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, data: { ok: true }, meta: { total: 1 } }),
    } as Response);

    const res = await apiRequest<{ ok: boolean }>('/jobs');
    expect(res).toEqual({ data: { ok: true }, meta: { total: 1 } });
    expect(getAccessToken()).toBe('jwt_123');

    const init = fetchSpy.mock.calls[0][1] as RequestInit;
    const headers = init.headers as Headers;
    expect(headers.get('Authorization')).toBe('Bearer jwt_123');
  });

  it('retries once after refreshing token on 401', async () => {
    setAccessToken('expired_jwt');
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: false,
        status: 401,
        json: async () => ({ success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: { accessToken: 'fresh_jwt' } }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ success: true, data: { items: ['job1'] } }),
      } as Response);

    const res = await apiRequest<{ items: string[] }>('/jobs');
    expect(res.data.items).toEqual(['job1']);
    expect(getAccessToken()).toBe('fresh_jwt');
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('throws structured ApiError on non-ok response', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Không có quyền truy cập' },
      }),
    } as Response);

    await expect(apiRequest('/users', {}, false)).rejects.toThrow(ApiError);
  });
});
