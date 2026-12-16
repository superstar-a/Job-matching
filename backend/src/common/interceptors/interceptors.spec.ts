import { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { RequestIdInterceptor } from './request-id.interceptor';
import { ResponseInterceptor } from './response.interceptor';

describe('Interceptors', () => {
  it('RequestIdInterceptor propagates incoming X-Request-Id or generates a new one', async () => {
    const interceptor = new RequestIdInterceptor();
    const setHeader = jest.fn();
    const req: { headers: Record<string, string>; requestId?: string } = { headers: {} };

    const ctx = {
      switchToHttp: () => ({
        getRequest: () => req,
        getResponse: () => ({ setHeader }),
      }),
    } as unknown as ExecutionContext;

    const next: CallHandler = { handle: () => of('ok') };
    await lastValueFrom(interceptor.intercept(ctx, next));

    expect(req.requestId).toMatch(/^req_/);
    expect(setHeader).toHaveBeenCalledWith('X-Request-Id', req.requestId);
  });

  it('ResponseInterceptor wraps API responses in standard envelope', async () => {
    const interceptor = new ResponseInterceptor();
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ url: '/api/v1/jobs', requestId: 'req_abc' }),
      }),
    } as unknown as ExecutionContext;

    const result = await lastValueFrom(
      interceptor.intercept(ctx, { handle: () => of({ items: [] }) }),
    );
    expect(result).toEqual({
      success: true,
      data: { items: [] },
      requestId: 'req_abc',
    });
  });

  it('ResponseInterceptor keeps /health endpoints flat', async () => {
    const interceptor = new ResponseInterceptor();
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ url: '/health/live', requestId: 'req_health' }),
      }),
    } as unknown as ExecutionContext;

    const result = await lastValueFrom(
      interceptor.intercept(ctx, { handle: () => of({ status: 'ok' }) }),
    );
    expect(result).toEqual({ status: 'ok' });
  });

  it('ResponseInterceptor preserves meta for paginated payloads', async () => {
    const interceptor = new ResponseInterceptor();
    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({ url: '/api/v1/jobs', requestId: 'req_page' }),
      }),
    } as unknown as ExecutionContext;

    const result = await lastValueFrom(
      interceptor.intercept(ctx, {
        handle: () => of({ data: [{ id: 1 }], meta: { page: 1, total: 1 } }),
      }),
    );
    expect(result).toEqual({
      success: true,
      data: [{ id: 1 }],
      meta: { page: 1, total: 1 },
      requestId: 'req_page',
    });
  });
});
