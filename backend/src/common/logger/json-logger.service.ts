import { ConsoleLogger, Injectable } from '@nestjs/common';

/**
 * Structured JSON logger for production observability and log aggregation.
 */
@Injectable()
export class JsonLoggerService extends ConsoleLogger {
  override log(message: unknown, context?: string): void {
    this.writeJson('info', message, context);
  }

  override warn(message: unknown, context?: string): void {
    this.writeJson('warn', message, context);
  }

  override error(message: unknown, stack?: string, context?: string): void {
    this.writeJson('error', message, context, stack);
  }

  private writeJson(level: string, message: unknown, context?: string, stack?: string): void {
    const entry: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      level,
      service: 'job-matching-backend',
      context: context ?? this.context ?? 'Application',
      message,
    };
    if (stack) {
      entry.stack = stack;
    }
    const line = JSON.stringify(entry);
    if (level === 'error') {
      process.stderr.write(`${line}\n`);
    } else {
      process.stdout.write(`${line}\n`);
    }
  }
}

