import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import type { RequestWithId } from './request-id.interceptor';

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
  requestId: string;
}

/**
 * Wraps API responses into the standard envelope defined in docs/03-API-AND-AI-SPEC.md.
 * Healthcheck endpoints (/health/*) are kept flat for container/orchestrator probes.
 */
@Injectable()
export class ResponseInterceptor<T> implements NestInterceptor<T, ApiSuccessResponse<T> | T> {
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiSuccessResponse<T> | T> {
    const request = context.switchToHttp().getRequest<RequestWithId>();
    const url = request.url ?? '';

    if (url.startsWith('/health')) {
      return next.handle();
    }

    return next.handle().pipe(
      map((payload: unknown) => {
        if (
          payload !== null &&
          typeof payload === 'object' &&
          'data' in payload &&
          'meta' in payload
        ) {
          const typed = payload as { data: T; meta: Record<string, unknown> };
          return {
            success: true as const,
            data: typed.data,
            meta: typed.meta,
            requestId: request.requestId ?? 'unknown',
          };
        }

        return {
          success: true as const,
          data: payload as T,
          requestId: request.requestId ?? 'unknown',
        };
      }),
    );
  }
}

