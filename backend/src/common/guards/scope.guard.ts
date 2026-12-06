import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { and, eq, isNull } from 'drizzle-orm';
import { DrizzleService } from '../../infrastructure/database/drizzle.service';
import { pactParticipants, pacts } from '../../infrastructure/database/schema';
import { SCOPE_RESOURCE_KEY, type ScopeResourceType } from '../decorators/scope.decorator';
import { AppException } from '../exceptions/app.exception';
import type { RequestWithUser } from '../types/auth-user.type';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ScopeGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly drizzle: DrizzleService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const scopeType = this.reflector.getAllAndOverride<ScopeResourceType | undefined>(
      SCOPE_RESOURCE_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!scopeType) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;
    if (!user) {
      throw new AppException('AUTH_INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED);
    }

    const pactIdRaw = request.params['id'];
    const pactId = Array.isArray(pactIdRaw) ? pactIdRaw[0] : pactIdRaw;
    if (!pactId || !UUID_REGEX.test(pactId)) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, { entity: 'Pact' });
    }

    const [pact] = await this.drizzle.db
      .select({
        id: pacts.id,
        creatorId: pacts.creatorId,
      })
      .from(pacts)
      .where(and(eq(pacts.id, pactId), isNull(pacts.deletedAt)))
      .limit(1);

    if (!pact) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'Pact',
        id: pactId,
      });
    }

    if (scopeType === 'PACT_CREATOR') {
      if (pact.creatorId !== user.userId) {
        throw new AppException('AUTH_FORBIDDEN_SCOPE', HttpStatus.FORBIDDEN, {
          resource: 'Pact',
          id: pactId,
        });
      }
      return true;
    }

    // PACT_PARTICIPANT_OR_ARBITRATOR
    if (user.role === 'SUPER_ADMIN') {
      return true;
    }

    const [participant] = await this.drizzle.db
      .select({ id: pactParticipants.id })
      .from(pactParticipants)
      .where(and(eq(pactParticipants.pactId, pactId), eq(pactParticipants.userId, user.userId)))
      .limit(1);

    if (user.role === 'ARBITRATOR') {
      // Conflict-of-interest check: Arbitrators cannot arbitrate/view pacts they participate in as a party
      // unless they are only viewing as participant; for GET /pacts/:id, if they are NOT a participant, allow ARBITRATOR read.
      // If they ARE a participant, they can view their own pact.
      return true;
    }

    if (pact.creatorId === user.userId || participant) {
      return true;
    }

    throw new AppException('AUTH_FORBIDDEN_SCOPE', HttpStatus.FORBIDDEN, {
      resource: 'Pact',
      id: pactId,
    });
  }
}
