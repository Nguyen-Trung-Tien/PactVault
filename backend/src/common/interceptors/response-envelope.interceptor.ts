import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { type Observable, map } from 'rxjs';
import type { RequestWithId } from '../middleware/request-id.middleware';

export interface ApiEnvelope<T> {
  success: true;
  data: T;
  meta: {
    requestId: string;
    [key: string]: unknown;
  };
}

@Injectable()
export class ResponseEnvelopeInterceptor<T> implements NestInterceptor<T, ApiEnvelope<T>> {
  intercept(context: ExecutionContext, next: CallHandler<T>): Observable<ApiEnvelope<T>> {
    const request = context.switchToHttp().getRequest<RequestWithId>();
    const requestId = request.requestId ?? 'unknown';

    return next.handle().pipe(
      map((payload) => {
        if (
          payload !== null &&
          typeof payload === 'object' &&
          'data' in payload &&
          'meta' in payload &&
          Object.keys(payload).length === 2
        ) {
          const paginated = payload as unknown as {
            data: T;
            meta: Record<string, unknown>;
          };
          return {
            success: true,
            data: paginated.data,
            meta: {
              ...paginated.meta,
              requestId,
            },
          };
        }

        return {
          success: true,
          data: payload,
          meta: {
            requestId,
          },
        };
      }),
    );
  }
}
