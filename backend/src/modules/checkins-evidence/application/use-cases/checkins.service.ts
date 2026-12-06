import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AppException } from '../../../../common/exceptions/app.exception';
import type { AuthUser } from '../../../../common/types/auth-user.type';
import { AuditLogsService } from '../../../audit-observability/application/use-cases/audit-logs.service';
import { LedgerService } from '../../../escrow-ledger/application/use-cases/ledger.service';
import { NotificationsService } from '../../../notifications-inapp/application/use-cases/notifications.service';
import { PactStateMachine } from '../../../pacts-lifecycle/domain/pact-state-machine';
import {
  CHECKINS_REPOSITORY,
  type CheckinRecord,
  type CheckinStatus,
  type ICheckinsRepository,
} from '../ports/checkins.repository.port';
import {
  extractGracePeriodMinutes,
  isAllowedEvidenceMimeType,
  isWithinCheckinWindow,
} from '../../domain/checkin-rules';
import { type IStoragePort, STORAGE_PORT } from '../../domain/storage.port';

@Injectable()
export class CheckinsService {
  constructor(
    @Inject(CHECKINS_REPOSITORY) private readonly checkinsRepo: ICheckinsRepository,
    @Inject(STORAGE_PORT) private readonly storagePort: IStoragePort,
    private readonly ledgerService: LedgerService,
    private readonly notificationsService: NotificationsService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async listPactCheckins(pactId: string, status?: CheckinStatus): Promise<CheckinRecord[]> {
    return this.checkinsRepo.listByPact(pactId, status);
  }

  async createUploadUrl(
    checkinId: string,
    userId: string,
    input: { mimeType: string; sizeBytes: number },
  ) {
    const context = await this.checkinsRepo.findCheckinContext(checkinId);
    if (!context) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'Checkin',
        id: checkinId,
      });
    }

    if (context.checkin.userId !== userId) {
      throw new AppException('AUTH_FORBIDDEN_SCOPE', HttpStatus.FORBIDDEN, {
        resource: 'Checkin',
        id: checkinId,
      });
    }

    if (context.pact.status !== 'ACTIVE') {
      throw new AppException('PACT_INVALID_TRANSITION', HttpStatus.CONFLICT, {
        pactStatus: context.pact.status,
        requiredStatus: 'ACTIVE',
      });
    }

    if (context.checkin.status !== 'PENDING') {
      throw new AppException('PACT_INVALID_TRANSITION', HttpStatus.CONFLICT, {
        checkinStatus: context.checkin.status,
        requiredStatus: 'PENDING',
      });
    }

    return this.storagePort.createPresignedUpload({
      userId,
      checkinId,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
    });
  }

  async uploadLocal(token: string, contentType: string, body: Buffer) {
    return this.storagePort.saveUploadedObject({
      token,
      contentType,
      body,
    });
  }

  async viewEvidence(storageKey: string) {
    return this.storagePort.readObject(storageKey);
  }

  async submitCheckin(
    checkinId: string,
    userId: string,
    input: { storageKey: string; mimeType: string; note?: string },
  ): Promise<CheckinRecord> {
    if (!isAllowedEvidenceMimeType(input.mimeType)) {
      throw new AppException('CHECKIN_INVALID_FILE', HttpStatus.BAD_REQUEST, {
        reason: 'UNSUPPORTED_MIME_TYPE',
        mimeType: input.mimeType,
      });
    }

    const fileExists = await this.storagePort.exists(input.storageKey);
    if (!fileExists) {
      throw new AppException('CHECKIN_INVALID_FILE', HttpStatus.BAD_REQUEST, {
        reason: 'STORAGE_OBJECT_NOT_FOUND',
        storageKey: input.storageKey,
      });
    }

    return this.checkinsRepo.runInTransaction(async (tx) => {
      const context = await tx.findCheckinContextForUpdate(checkinId);
      if (!context) {
        throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
          entity: 'Checkin',
          id: checkinId,
        });
      }

      if (context.checkin.userId !== userId) {
        throw new AppException('AUTH_FORBIDDEN_SCOPE', HttpStatus.FORBIDDEN, {
          resource: 'Checkin',
          id: checkinId,
        });
      }

      if (context.pact.status !== 'ACTIVE') {
        throw new AppException('PACT_INVALID_TRANSITION', HttpStatus.CONFLICT, {
          pactStatus: context.pact.status,
          requiredStatus: 'ACTIVE',
        });
      }

      if (context.checkin.status !== 'PENDING') {
        throw new AppException('PACT_INVALID_TRANSITION', HttpStatus.CONFLICT, {
          checkinStatus: context.checkin.status,
          requiredStatus: 'PENDING',
        });
      }

      const now = new Date();
      const graceMinutes = extractGracePeriodMinutes(context.pact.termsSnapshot);
      if (!isWithinCheckinWindow(context.checkin.dueAt, graceMinutes, now)) {
        throw new AppException('CHECKIN_WINDOW_EXPIRED', HttpStatus.UNPROCESSABLE_ENTITY, {
          dueAt: context.checkin.dueAt.toISOString(),
          gracePeriodMinutes: graceMinutes,
          timezone: context.pact.timezone,
        });
      }

      const updated = await tx.markCheckinSubmitted({
        checkinId,
        storageKey: input.storageKey,
        mimeType: input.mimeType,
        note: input.note?.trim() || null,
        submittedAt: now,
      });

      const peerIds = context.participantUserIds.filter((id) => id !== userId);
      await this.notificationsService.notify(
        peerIds.map((peerId) => ({
          userId: peerId,
          type: 'CHECKIN_SUBMITTED' as const,
          payload: {
            pactId: context.pact.id,
            pactTitle: context.pact.title,
            checkinId,
            submittedByUserId: userId,
          },
        })),
        tx.db,
      );

      return updated;
    });
  }

  async flagCheckin(
    checkinId: string,
    actor: AuthUser,
    reason: string,
    requestId: string,
    ipAddress: string | null,
  ) {
    return this.checkinsRepo.runInTransaction(async (tx) => {
      const context = await tx.findCheckinContextForUpdate(checkinId);
      if (!context) {
        throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
          entity: 'Checkin',
          id: checkinId,
        });
      }

      if (!context.participantUserIds.includes(actor.userId)) {
        throw new AppException('AUTH_FORBIDDEN_SCOPE', HttpStatus.FORBIDDEN, {
          resource: 'Checkin',
          id: checkinId,
        });
      }

      if (context.checkin.userId === actor.userId) {
        throw new AppException('CHECKIN_SELF_FLAG_FORBIDDEN', HttpStatus.FORBIDDEN, {
          checkinId,
        });
      }

      if (context.checkin.status !== 'SUBMITTED') {
        throw new AppException('PACT_INVALID_TRANSITION', HttpStatus.CONFLICT, {
          checkinStatus: context.checkin.status,
          requiredStatus: 'SUBMITTED',
        });
      }

      if (context.pact.status !== 'ACTIVE' && context.pact.status !== 'DISPUTED') {
        PactStateMachine.assertTransition(context.pact.status, 'DISPUTED');
      }

      await tx.markCheckinFlagged(checkinId);

      if (context.pact.status === 'ACTIVE') {
        await tx.markPactDisputed(context.pact.id);
      }

      // Freeze accused user's escrow -> USER_DISPUTE_HOLD if not already frozen for this pact
      const [escrowAcc, disputeHoldAcc] = await Promise.all([
        tx.ledgerTx.findUserAccount(context.checkin.userId, 'USER_ESCROW'),
        tx.ledgerTx.findUserAccount(context.checkin.userId, 'USER_DISPUTE_HOLD'),
      ]);

      if (!escrowAcc || !disputeHoldAcc) {
        throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
          entity: 'LedgerAccount',
          userId: context.checkin.userId,
        });
      }

      if (escrowAcc.balanceVnd >= context.pact.stakeAmountVnd) {
        await this.ledgerService.executeTransfer(
          {
            idempotencyKey: `dispute-freeze:${context.pact.id}:${context.checkin.userId}`,
            txType: 'DISPUTE_FREEZE',
            referenceType: 'PACT',
            referenceId: context.pact.id,
            legs: [
              {
                accountId: escrowAcc.id,
                direction: 'DEBIT',
                amountVnd: context.pact.stakeAmountVnd,
              },
              {
                accountId: disputeHoldAcc.id,
                direction: 'CREDIT',
                amountVnd: context.pact.stakeAmountVnd,
              },
            ],
            metadata: {
              pactId: context.pact.id,
              checkinId,
              accusedUserId: context.checkin.userId,
              raisedByUserId: actor.userId,
            },
          },
          tx.ledgerTx,
        );
      }

      const slaDueAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
      const dispute = await tx.createDispute({
        pactId: context.pact.id,
        checkinId,
        raisedByUserId: actor.userId,
        accusedUserId: context.checkin.userId,
        flagReason: reason.trim(),
        slaDueAt,
      });

      await this.notificationsService.notify(
        [
          {
            userId: context.checkin.userId,
            type: 'DISPUTE_OPENED',
            payload: {
              disputeId: dispute.id,
              pactId: context.pact.id,
              pactTitle: context.pact.title,
              checkinId,
              raisedByUserId: actor.userId,
            },
          },
        ],
        tx.db,
      );

      await this.auditLogsService.record(
        {
          actorId: actor.userId,
          actorRole: actor.role,
          action: 'CHECKIN_FLAGGED',
          entityType: 'DISPUTE',
          entityId: dispute.id,
          requestId,
          ipAddress,
          metadata: {
            pactId: context.pact.id,
            checkinId,
            accusedUserId: context.checkin.userId,
            freezeAmountVnd: context.pact.stakeAmountVnd,
          },
        },
        tx.db,
      );

      return dispute;
    });
  }
}
