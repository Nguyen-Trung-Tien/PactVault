import { createParamDecorator, type ExecutionContext, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import { AppException } from '../exceptions/app.exception';

export const IdempotencyKey = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest<Request>();
    const raw = request.headers['idempotency-key'];
    const key = Array.isArray(raw) ? raw[0] : raw;
    if (!key || key.trim().length === 0 || key.trim().length > 128) {
      throw new AppException('IDEMPOTENCY_KEY_REQUIRED', HttpStatus.BAD_REQUEST, {
        header: 'Idempotency-Key',
      });
    }
    return key.trim();
  },
);
