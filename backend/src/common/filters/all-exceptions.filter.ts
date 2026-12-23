import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';

type SafeErrorBody = {
  statusCode: number;
  message: string | string[];
  error: string;
};

const SENSITIVE_KEY =
  /(password|secret|token|authorization|cookie|database_url|connectionstring)/i;

function sanitizeForLog(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[truncated]';
  if (value == null) return value;
  if (typeof value === 'string') {
    if (value.length > 500) return `${value.slice(0, 500)}…`;
    if (/^data:/i.test(value)) return '[data-url omitted]';
    return value;
  }
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeForLog(item, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(
    value as Record<string, unknown>,
  )) {
    if (SENSITIVE_KEY.test(key)) {
      out[key] = '[redacted]';
      continue;
    }
    out[key] = sanitizeForLog(nested, depth + 1);
  }
  return out;
}

function httpExceptionBody(exception: HttpException): SafeErrorBody {
  const status = exception.getStatus();
  const response = exception.getResponse();
  const fallback = HttpStatus[status] ?? 'Error';

  if (typeof response === 'string') {
    return {
      statusCode: status,
      message: response,
      error: fallback,
    };
  }

  if (response && typeof response === 'object') {
    const record = response as Record<string, unknown>;
    const message =
      typeof record.message === 'string' || Array.isArray(record.message)
        ? (record.message as string | string[])
        : exception.message;
    const error = typeof record.error === 'string' ? record.error : fallback;
    return {
      statusCode:
        typeof record.statusCode === 'number' ? record.statusCode : status,
      message,
      error,
    };
  }

  return {
    statusCode: status,
    message: exception.message || 'Request failed',
    error: fallback,
  };
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    if (host.getType() !== 'http') {
      if (exception instanceof Error) {
        this.logger.error(
          exception.message,
          exception.stack?.split('\n').slice(0, 8).join('\n'),
        );
      }
      return;
    }

    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let body: SafeErrorBody;

    if (exception instanceof HttpException) {
      body = httpExceptionBody(exception);
      if (body.statusCode >= 500) {
        this.logger.error(
          `${request.method} ${request.originalUrl ?? request.url} → ${body.statusCode}`,
          exception.stack?.split('\n').slice(0, 8).join('\n'),
        );
      } else if (body.statusCode >= 400) {
        this.logger.warn(
          `${request.method} ${request.originalUrl ?? request.url} → ${body.statusCode}: ${
            Array.isArray(body.message) ? body.message.join('; ') : body.message
          }`,
        );
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      body = this.mapPrismaError(exception);
      this.logger.error(
        `${request.method} ${request.originalUrl ?? request.url} → Prisma ${exception.code}`,
        exception.message,
      );
    } else {
      this.logger.error(
        `${request.method} ${request.originalUrl ?? request.url} → 500`,
        exception instanceof Error
          ? exception.stack?.split('\n').slice(0, 8).join('\n')
          : String(sanitizeForLog(exception)),
      );
      body = {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Internal server error',
        error: 'Internal Server Error',
      };
    }

    response.status(body.statusCode).json(body);
  }

  private mapPrismaError(
    exception: Prisma.PrismaClientKnownRequestError,
  ): SafeErrorBody {
    switch (exception.code) {
      case 'P2002':
        return {
          statusCode: HttpStatus.CONFLICT,
          message: 'A record with that value already exists',
          error: 'Conflict',
        };
      case 'P2025':
        return {
          statusCode: HttpStatus.NOT_FOUND,
          message: 'Record not found',
          error: 'Not Found',
        };
      default:
        return {
          statusCode: HttpStatus.BAD_REQUEST,
          message: 'Database request failed',
          error: 'Bad Request',
        };
    }
  }
}
