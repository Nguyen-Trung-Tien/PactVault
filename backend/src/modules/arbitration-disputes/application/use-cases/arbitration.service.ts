import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AppException } from '../../../../common/exceptions/app.exception';
import type { AuthUser } from '../../../../common/types/auth-user.type';
import { AuditLogsService } from '../../../audit-observability/application/use-cases/audit-logs.service';
import { LedgerService } from '../../../escrow-ledger/application/use-cases/ledger.service';
import { NotificationsService } from '../../../notifications-inapp/application/use-cases/notifications.service';
import {
  DISPUTES_REPOSITORY,
  type IDisputesRepository,
  type WarRoomDetail,
} from '../ports/disputes.repository.port';
import {
  computeDryRunPreview,
  type DisputeStatus,
  type DisputeVerdict,
  type DryRunPayoutPreview,
} from '../../domain/dispute-verdict';

@Injectable()
export class ArbitrationService {
  constructor(
    @Inject(DISPUTES_REPOSITORY) private readonly disputesRepo: IDisputesRepository,
    private readonly ledgerService: LedgerService,
    private readonly notificationsService: NotificationsService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async listMyDisputes(
    userId: string,
    query: { page: number; limit: number; status?: DisputeStatus },
  ) {
    const { items, total } = await this.disputesRepo.listMine(userId, query);
    return {
      data: items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async submitRebuttal(
    disputeId: string,
    userId: string,
    input: { note: string; storageKey?: string },
  ) {
    const detail = await this.disputesRepo.getWarRoomDetail(disputeId);
    if (!detail) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'Dispute',
        id: disputeId,
      });
    }

    const isParticipant = detail.participants.some((p) => p.userId === userId);
    if (!isParticipant) {
      throw new AppException('AUTH_FORBIDDEN_SCOPE', HttpStatus.FORBIDDEN, {
        resource: 'Dispute',
        id: disputeId,
      });
    }

    if (detail.dispute.status !== 'OPEN' && detail.dispute.status !== 'UNDER_REVIEW') {
      throw new AppException('DISPUTE_ALREADY_RESOLVED', HttpStatus.CONFLICT, {
        disputeId,
        status: detail.dispute.status,
      });
    }

    const evidence = await this.disputesRepo.addRebuttal({
      disputeId,
      submittedByUserId: userId,
      note: input.note.trim(),
      storageKey: input.storageKey?.trim() || null,
    });

    const otherParticipants = detail.participants
      .filter((p) => p.userId !== userId)
      .map((p) => ({
        userId: p.userId,
        type: 'DISPUTE_REBUTTAL' as const,
        payload: {
          disputeId,
          pactId: detail.termsBlock.pactId,
          submittedByUserId: userId,
        },
      }));

    await this.notificationsService.notify(otherParticipants);
    return evidence;
  }

  async getQueue(query: { page: number; limit: number; status?: DisputeStatus }) {
    const { items, total } = await this.disputesRepo.listQueue(query);
    return {
      data: items,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async getWarRoom(disputeId: string, arbitrator: AuthUser): Promise<WarRoomDetail> {
    const detail = await this.disputesRepo.getWarRoomDetail(disputeId);
    if (!detail) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'Dispute',
        id: disputeId,
      });
    }

    this.assertNoConflictOfInterest(detail, arbitrator.userId);
    return detail;
  }

  async dryRun(
    disputeId: string,
    arbitrator: AuthUser,
    verdict: DisputeVerdict,
  ): Promise<DryRunPayoutPreview> {
    const detail = await this.getWarRoom(disputeId, arbitrator);

    if (detail.dispute.status !== 'OPEN' && detail.dispute.status !== 'UNDER_REVIEW') {
      throw new AppException('DISPUTE_ALREADY_RESOLVED', HttpStatus.CONFLICT, {
        disputeId,
        status: detail.dispute.status,
      });
    }

    return computeDryRunPreview({
      disputeId: detail.dispute.id,
      pactId: detail.termsBlock.pactId,
      pactEndsAt: detail.termsBlock.endsAt,
      accusedUserId: detail.dispute.accusedUserId,
      otherOpenDisputesCount: detail.otherOpenDisputesCount,
      verdict,
      participants: detail.participants.map((p) => ({
        userId: p.userId,
        fullName: p.fullName,
        status: p.status,
        stakedAmountVnd: p.stakedAmountVnd,
        escrowBalanceVnd: p.escrowBalanceVnd,
        disputeHoldBalanceVnd: p.disputeHoldBalanceVnd,
      })),
    });
  }

  async resolve(
    disputeId: string,
    arbitrator: AuthUser,
    input: { verdict: DisputeVerdict; resolutionReason: string },
    idempotencyKey: string,
    requestId: string,
    ipAddress: string | null,
  ) {
    const reason = input.resolutionReason?.trim() ?? '';
    if (reason.length < 20) {
      throw new AppException('DISPUTE_REASON_REQUIRED', HttpStatus.BAD_REQUEST, {
        minLength: 20,
        actualLength: reason.length,
      });
    }

    return this.disputesRepo.runInTransaction(async (tx) => {
      const detail = await tx.getWarRoomForUpdate(disputeId);
      if (!detail) {
        throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
          entity: 'Dispute',
          id: disputeId,
        });
      }

      this.assertNoConflictOfInterest(detail, arbitrator.userId);

      if (detail.dispute.status !== 'OPEN' && detail.dispute.status !== 'UNDER_REVIEW') {
        throw new AppException('DISPUTE_ALREADY_RESOLVED', HttpStatus.CONFLICT, {
          disputeId,
          status: detail.dispute.status,
        });
      }

      const now = new Date();
      const preview = computeDryRunPreview({
        disputeId: detail.dispute.id,
        pactId: detail.termsBlock.pactId,
        pactEndsAt: detail.termsBlock.endsAt,
        accusedUserId: detail.dispute.accusedUserId,
        otherOpenDisputesCount: detail.otherOpenDisputesCount,
        verdict: input.verdict,
        participants: detail.participants.map((p) => ({
          userId: p.userId,
          fullName: p.fullName,
          status: p.status,
          stakedAmountVnd: p.stakedAmountVnd,
          escrowBalanceVnd: p.escrowBalanceVnd,
          disputeHoldBalanceVnd: p.disputeHoldBalanceVnd,
        })),
        now,
      });

      if (input.verdict === 'RESOLVED_UPHELD') {
        await tx.updateCheckinStatus(detail.dispute.checkinId, 'VERIFIED');
      } else if (input.verdict === 'RESOLVED_PENALIZED') {
        await tx.updateCheckinStatus(detail.dispute.checkinId, 'REJECTED');
        const accusedParticipant = detail.participants.find(
          (p) => p.userId === detail.dispute.accusedUserId,
        );
        if (accusedParticipant) {
          await tx.incrementParticipantMissedCount(accusedParticipant.participantId);
        }
      }

      const forfeitPoolAcc =
        input.verdict === 'RESOLVED_PENALIZED'
          ? await tx.ledgerTx.findSystemAccount('SYSTEM_FORFEIT_POOL')
          : null;

      if (input.verdict === 'RESOLVED_PENALIZED' && !forfeitPoolAcc) {
        throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
          entity: 'SystemLedgerAccount',
          accountType: 'SYSTEM_FORFEIT_POOL',
        });
      }

      for (const delta of preview.participants) {
        const participant = detail.participants.find((p) => p.userId === delta.userId);
        if (!participant) continue;

        if (delta.projectedStatus !== delta.currentStatus) {
          await tx.updateParticipantStatus(participant.participantId, delta.projectedStatus);
        }

        if (delta.trustScoreDelta !== 0) {
          await tx.adjustUserTrustScore(delta.userId, delta.trustScoreDelta);
        }

        if (input.verdict === 'RESOLVED_UPHELD' && delta.escrowDeltaVnd > 0) {
          const [holdAcc, escrowAcc] = await Promise.all([
            tx.ledgerTx.findUserAccount(delta.userId, 'USER_DISPUTE_HOLD'),
            tx.ledgerTx.findUserAccount(delta.userId, 'USER_ESCROW'),
          ]);
          if (holdAcc && escrowAcc) {
            await this.ledgerService.executeTransfer(
              {
                idempotencyKey: `${idempotencyKey}:unfreeze:${delta.userId}`,
                txType: 'DISPUTE_UNFREEZE',
                referenceType: 'DISPUTE',
                referenceId: disputeId,
                legs: [
                  { accountId: holdAcc.id, direction: 'DEBIT', amountVnd: delta.escrowDeltaVnd },
                  { accountId: escrowAcc.id, direction: 'CREDIT', amountVnd: delta.escrowDeltaVnd },
                ],
                metadata: { disputeId, pactId: detail.termsBlock.pactId },
              },
              tx.ledgerTx,
            );
          }
        }

        if (
          input.verdict === 'RESOLVED_PENALIZED' &&
          (delta.disputeHoldDeltaVnd < 0 || delta.escrowDeltaVnd < 0)
        ) {
          const legs: Array<{ accountId: string; direction: 'DEBIT' | 'CREDIT'; amountVnd: number }> =
            [];
          let totalForfeit = 0;

          if (delta.disputeHoldDeltaVnd < 0) {
            const holdAcc = await tx.ledgerTx.findUserAccount(delta.userId, 'USER_DISPUTE_HOLD');
            const amt = Math.abs(delta.disputeHoldDeltaVnd);
            if (holdAcc && amt > 0) {
              legs.push({ accountId: holdAcc.id, direction: 'DEBIT', amountVnd: amt });
              totalForfeit += amt;
            }
          }

          if (delta.escrowDeltaVnd < 0) {
            const escrowAcc = await tx.ledgerTx.findUserAccount(delta.userId, 'USER_ESCROW');
            const amt = Math.abs(delta.escrowDeltaVnd);
            if (escrowAcc && amt > 0) {
              legs.push({ accountId: escrowAcc.id, direction: 'DEBIT', amountVnd: amt });
              totalForfeit += amt;
            }
          }

          if (totalForfeit > 0 && forfeitPoolAcc) {
            legs.push({ accountId: forfeitPoolAcc.id, direction: 'CREDIT', amountVnd: totalForfeit });
            await this.ledgerService.executeTransfer(
              {
                idempotencyKey: `${idempotencyKey}:forfeit:${delta.userId}`,
                txType: 'SETTLEMENT_FORFEIT',
                referenceType: 'DISPUTE',
                referenceId: disputeId,
                legs,
                metadata: { disputeId, pactId: detail.termsBlock.pactId, userId: delta.userId },
              },
              tx.ledgerTx,
            );
          }
        }

        if (input.verdict === 'RESOLVED_CANCELLED' && delta.availableDeltaVnd > 0) {
          const [availableAcc, escrowAcc, holdAcc] = await Promise.all([
            tx.ledgerTx.findUserAccount(delta.userId, 'USER_AVAILABLE'),
            tx.ledgerTx.findUserAccount(delta.userId, 'USER_ESCROW'),
            tx.ledgerTx.findUserAccount(delta.userId, 'USER_DISPUTE_HOLD'),
          ]);

          const legs: Array<{ accountId: string; direction: 'DEBIT' | 'CREDIT'; amountVnd: number }> =
            [];
          let totalRefund = 0;

          if (delta.escrowDeltaVnd < 0 && escrowAcc) {
            const amt = Math.abs(delta.escrowDeltaVnd);
            legs.push({ accountId: escrowAcc.id, direction: 'DEBIT', amountVnd: amt });
            totalRefund += amt;
          }
          if (delta.disputeHoldDeltaVnd < 0 && holdAcc) {
            const amt = Math.abs(delta.disputeHoldDeltaVnd);
            legs.push({ accountId: holdAcc.id, direction: 'DEBIT', amountVnd: amt });
            totalRefund += amt;
          }

          if (totalRefund > 0 && availableAcc) {
            legs.push({ accountId: availableAcc.id, direction: 'CREDIT', amountVnd: totalRefund });
            await this.ledgerService.executeTransfer(
              {
                idempotencyKey: `${idempotencyKey}:refund:${delta.userId}`,
                txType: 'SETTLEMENT_REFUND',
                referenceType: 'DISPUTE',
                referenceId: disputeId,
                legs,
                metadata: { disputeId, pactId: detail.termsBlock.pactId, userId: delta.userId },
              },
              tx.ledgerTx,
            );
          }
        }
      }

      if (input.verdict === 'RESOLVED_CANCELLED') {
        await tx.closeOtherOpenDisputesAsCancelled(
          detail.termsBlock.pactId,
          disputeId,
          arbitrator.userId,
          reason,
          now,
        );
      }

      if (preview.projectedPactStatus !== detail.termsBlock.status) {
        await tx.updatePactStatus(detail.termsBlock.pactId, preview.projectedPactStatus);
      }

      const resolvedDispute = await tx.resolveDisputeRow({
        disputeId,
        status: input.verdict,
        arbitratorId: arbitrator.userId,
        resolutionReason: reason,
        resolvedAt: now,
      });

      await this.notificationsService.notify(
        detail.participants.map((p) => ({
          userId: p.userId,
          type: 'DISPUTE_RESOLVED' as const,
          payload: {
            disputeId,
            pactId: detail.termsBlock.pactId,
            pactTitle: detail.termsBlock.title,
            verdict: input.verdict,
            projectedPactStatus: preview.projectedPactStatus,
          },
        })),
        tx.db,
      );

      await this.auditLogsService.record(
        {
          actorId: arbitrator.userId,
          actorRole: arbitrator.role,
          action: 'DISPUTE_RESOLVED',
          entityType: 'DISPUTE',
          entityId: disputeId,
          requestId,
          ipAddress,
          metadata: {
            pactId: detail.termsBlock.pactId,
            verdict: input.verdict,
            projectedPactStatus: preview.projectedPactStatus,
            forfeitPoolDeltaVnd: preview.forfeitPoolDeltaVnd,
          },
        },
        tx.db,
      );

      return resolvedDispute;
    });
  }

  private assertNoConflictOfInterest(detail: WarRoomDetail, arbitratorUserId: string): void {
    const isParticipant = detail.participants.some((p) => p.userId === arbitratorUserId);
    if (isParticipant) {
      throw new AppException('DISPUTE_CONFLICT_OF_INTEREST', HttpStatus.FORBIDDEN, {
        disputeId: detail.dispute.id,
        pactId: detail.termsBlock.pactId,
      });
    }
  }
}
