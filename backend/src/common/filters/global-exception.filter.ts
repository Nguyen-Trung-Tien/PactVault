import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Response } from 'express';
import { Logger } from 'nestjs-pino';
import { AppException, type ErrorCode } from '../exceptions/app.exception';
import { DomainError } from '../exceptions/domain.error';
import type { RequestWithId } from '../middleware/request-id.middleware';

interface ErrorEnvelope {
  success: false;
  error: {
    code: ErrorCode;
    details: Record<string, unknown>;
    requestId: string;
  };
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: Logger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<RequestWithId>();
    const response = ctx.getResponse<Response>();
    const requestId = request.requestId ?? 'unknown';

    const { statusCode, code, details } = this.mapException(exception, requestId);

    const body: ErrorEnvelope = {
      success: false,
      error: {
        code,
        details,
        requestId,
      },
    };

    response.status(statusCode).json(body);
  }

  private mapException(
    exception: unknown,
    requestId: string,
  ): { statusCode: number; code: ErrorCode; details: Record<string, unknown> } {
    if (exception instanceof AppException) {
      return {
        statusCode: exception.getStatus(),
        code: exception.code,
        details: exception.details,
      };
    }

    if (exception instanceof DomainError) {
      return {
        statusCode: exception.statusCode,
        code: exception.code,
        details: exception.details,
      };
    }

    if (exception instanceof ThrottlerException) {
      return {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        code: 'RATE_LIMIT_EXCEEDED',
        details: {},
      };
    }

    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const rawResponse = exception.getResponse();

      if (statusCode === Number(HttpStatus.BAD_REQUEST)) {
        const fields =
          typeof rawResponse === 'object' &&
          rawResponse !== null &&
          'message' in rawResponse
            ? rawResponse.message
            : undefined;
        return {
          statusCode,
          code: 'VALIDATION_FAILED',
          details: fields !== undefined ? { fields } : {},
        };
      }

      if (statusCode === Number(HttpStatus.NOT_FOUND)) {
        return { statusCode, code: 'RESOURCE_NOT_FOUND', details: {} };
      }

      if (statusCode === Number(HttpStatus.UNAUTHORIZED)) {
        return { statusCode, code: 'AUTH_INVALID_CREDENTIALS', details: {} };
      }

      if (statusCode === Number(HttpStatus.FORBIDDEN)) {
        return { statusCode, code: 'AUTH_FORBIDDEN_ROLE', details: {} };
      }

      return { statusCode, code: 'INTERNAL_SERVER_ERROR', details: {} };
    }

    this.logger.error(
      { err: exception, requestId },
      'Unhandled exception caught by GlobalExceptionFilter',
    );

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_SERVER_ERROR',
      details: {},
    };
  }
}
