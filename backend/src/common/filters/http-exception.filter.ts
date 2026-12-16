import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { Response } from 'express';
import type { RequestWithId } from '../interceptors/request-id.interceptor';

interface NormalizedErrorBody {
  code: string;
  message: string;
  details: unknown[];
}

/**
 * Converts all thrown exceptions into the unified error envelope
 * specified in docs/03-API-AND-AI-SPEC.md.
 */
@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithId>();
    const incomingId = request.headers?.['x-request-id'];
    const requestId =
      request.requestId ??
      (typeof incomingId === 'string' && incomingId.trim().length > 0
        ? incomingId.trim()
        : `req_${randomUUID()}`);

    if (typeof response.setHeader === 'function') {
      response.setHeader('X-Request-Id', requestId);
    }

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const normalized = this.normalizeError(exception, status);

    if (status >= 500) {
      this.logger.error(
        `[${requestId}] ${request.method} ${request.url} -> ${status}: ${normalized.message}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    response.status(status).json({
      success: false,
      error: normalized,
      requestId,
    });
  }

  private normalizeError(exception: unknown, status: number): NormalizedErrorBody {
    if (exception instanceof HttpException) {
      const res = exception.getResponse();
      if (typeof res === 'string') {
        return { code: this.statusToCode(status), message: res, details: [] };
      }
      if (typeof res === 'object' && res !== null) {
        const record = res as Record<string, unknown>;
        const rawMessage = record.message;
        const code =
          typeof record.code === 'string' ? record.code : this.statusToCode(status);

        if (Array.isArray(rawMessage)) {
          return {
            code: 'VALIDATION_ERROR',
            message: 'Dữ liệu đầu vào không hợp lệ.',
            details: rawMessage,
          };
        }

        return {
          code,
          message: typeof rawMessage === 'string' ? rawMessage : exception.message,
          details: Array.isArray(record.details) ? record.details : [],
        };
      }
    }

    return {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Đã xảy ra lỗi hệ thống. Vui lòng thử lại sau.',
      details: [],
    };
  }

  private statusToCode(status: number): string {
    const map: Record<number, string> = {
      400: 'BAD_REQUEST',
      401: 'UNAUTHORIZED',
      403: 'FORBIDDEN',
      404: 'NOT_FOUND',
      409: 'CONFLICT',
      422: 'UNPROCESSABLE_ENTITY',
      429: 'TOO_MANY_REQUESTS',
      503: 'SERVICE_UNAVAILABLE',
    };
    return map[status] ?? 'INTERNAL_SERVER_ERROR';
  }
}
