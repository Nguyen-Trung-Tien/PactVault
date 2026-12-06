import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { eq } from 'drizzle-orm';
import { pactParticipants, pacts } from '../../../../infrastructure/database/schema';
import { AuditLogsService } from '../../../audit-observability/application/use-cases/audit-logs.service';
import { LedgerService } from '../../../escrow-ledger/application/use-cases/ledger.service';
import { NotificationsService } from '../../../notifications-inapp/application/use-cases/notifications.service';
import { DrizzleSchedulerRepository } from '../../infrastructure/drizzle-scheduler.repository';

export interface SchedulerCycleResult {
  activatedCount: number;
  missedCheckinsCount: number;
  verifiedCheckinsCount: number;
  settledPactIds: string[];
}

@Injectable()
export class SettlementSchedulerService {
  private readonly logger = new Logger(SettlementSchedulerService.name);

  constructor(
    private readonly schedulerRepo: DrizzleSchedulerRepository,
    private readonly ledgerService: LedgerService,
    private readonly notificationsService: NotificationsService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  @Cron('*/5 * * * *')
  async handleCron(): Promise<void> {
    const result = await this.runCycle();
    if (
      result.activatedCount > 0 ||
      result.missedCheckinsCount > 0 ||
      result.verifiedCheckinsCount > 0 ||
      result.settledPactIds.length > 0
    ) {
      this.logger.log(
        `Scheduler cycle complete: activated=${result.activatedCount}, missed=${result.missedCheckinsCount}, verified=${result.verifiedCheckinsCount}, settled=${result.settledPactIds.length}`,
      );
    }
  }

  async runCycle(now: Date = new Date()): Promise<SchedulerCycleResult> {
    const activated = await this.schedulerRepo.activateDueLockedPacts(now);
    for (const pact of activated) {
      await this.notificationsService.notify(
        pact.participantUserIds.map((userId) => ({
          userId,
          type: 'PACT_ACTIVATED' as const,
          payload: { pactId: pact.id, pactTitle: pact.title },
        })),
      );
    }

    const missedCheckinsCount = await this.schedulerRepo.markOverduePendingCheckinsMissed(now);
    const verifiedCheckinsCount = await this.schedulerRepo.autoVerifyGraceWindowCheckins(now);

    const candidateIds = await this.schedulerRepo.findSettlementCandidatePactIds(now);
    const settledPactIds: string[] = [];

    for (const pactId of candidateIds) {
      const settledId = await this.settleSinglePact(pactId, now);
      if (settledId) {
        settledPactIds.push(settledId);
      }
    }

    return {
      activatedCount: activated.length,
      missedCheckinsCount,
      verifiedCheckinsCount,
      settledPactIds,
    };
  }

  private async settleSinglePact(pactId: string, now: Date): Promise<string | null> {
    return this.schedulerRepo.runPactSettlementTransaction(pactId, async (ctx) => {
      if (ctx.openDisputesCount > 0) {
        return null;
      }

      if (ctx.pact.status === 'ACTIVE') {
        await ctx.db
          .update(pacts)
          .set({ status: 'SETTLING', updatedAt: now })
          .where(eq(pacts.id, pactId));
      }

      const forfeitPoolAcc = await ctx.ledgerTx.findSystemAccount('SYSTEM_FORFEIT_POOL');
      if (!forfeitPoolAcc) {
        return null;
      }

      const sortedParticipants = [...ctx.participants].sort((a, b) =>
        a.userId.localeCompare(b.userId),
      );

      const winnerUserIds: string[] = [];
      let totalForfeitPoolVnd = 0;

      for (const participant of sortedParticipants) {
        if (participant.status === 'FORFEITED') {
          totalForfeitPoolVnd += participant.stakedAmountVnd;
          continue;
        }

        if (participant.status !== 'STAKED') {
          continue;
        }

        const isForfeited = participant.missedCount > ctx.pact.maxMissedCheckins;
        if (isForfeited) {
          const escrowAcc = await ctx.ledgerTx.findUserAccount(participant.userId, 'USER_ESCROW');
          if (escrowAcc && participant.stakedAmountVnd > 0) {
            await this.ledgerService.executeTransfer(
              {
                idempotencyKey: `settlement-forfeit:${pactId}:${participant.userId}`,
                txType: 'SETTLEMENT_FORFEIT',
                referenceType: 'PACT',
                referenceId: pactId,
                legs: [
                  {
                    accountId: escrowAcc.id,
                    direction: 'DEBIT',
                    amountVnd: participant.stakedAmountVnd,
                  },
                  {
                    accountId: forfeitPoolAcc.id,
                    direction: 'CREDIT',
                    amountVnd: participant.stakedAmountVnd,
                  },
                ],
                metadata: { pactId, userId: participant.userId },
              },
              ctx.ledgerTx,
            );
          }

          await ctx.db
            .update(pactParticipants)
            .set({ status: 'FORFEITED', payoutAmountVnd: 0 })
            .where(eq(pactParticipants.id, participant.id));

          await this.schedulerRepo.adjustUserTrustScore(ctx.db, participant.userId, -30);
          totalForfeitPoolVnd += participant.stakedAmountVnd;
        } else {
          const [escrowAcc, availableAcc] = await Promise.all([
            ctx.ledgerTx.findUserAccount(participant.userId, 'USER_ESCROW'),
            ctx.ledgerTx.findUserAccount(participant.userId, 'USER_AVAILABLE'),
          ]);

          if (escrowAcc && availableAcc && participant.stakedAmountVnd > 0) {
            await this.ledgerService.executeTransfer(
              {
                idempotencyKey: `settlement-refund:${pactId}:${participant.userId}`,
                txType: 'SETTLEMENT_REFUND',
                referenceType: 'PACT',
                referenceId: pactId,
                legs: [
                  {
                    accountId: escrowAcc.id,
                    direction: 'DEBIT',
                    amountVnd: participant.stakedAmountVnd,
                  },
                  {
                    accountId: availableAcc.id,
                    direction: 'CREDIT',
                    amountVnd: participant.stakedAmountVnd,
                  },
                ],
                metadata: { pactId, userId: participant.userId },
              },
              ctx.ledgerTx,
            );
          }

          await ctx.db
            .update(pactParticipants)
            .set({ status: 'COMPLETED', payoutAmountVnd: participant.stakedAmountVnd })
            .where(eq(pactParticipants.id, participant.id));

          await this.schedulerRepo.adjustUserTrustScore(ctx.db, participant.userId, 20);
          winnerUserIds.push(participant.userId);
        }
      }

      if (totalForfeitPoolVnd > 0 && winnerUserIds.length > 0) {
        const winnerAccountIds: string[] = [];
        for (const winnerId of winnerUserIds) {
          const acc = await ctx.ledgerTx.findUserAccount(winnerId, 'USER_AVAILABLE');
          if (acc) {
            winnerAccountIds.push(acc.id);
          }
        }

        if (winnerAccountIds.length > 0) {
          const { shareVnd } = await this.ledgerService.distributePool(
            {
              idempotencyKey: `settlement-reward:${pactId}`,
              txType: 'SETTLEMENT_REWARD',
              referenceType: 'PACT',
              referenceId: pactId,
              totalPoolVnd: totalForfeitPoolVnd,
              sourceAccountId: forfeitPoolAcc.id,
              winnerAccountIds,
              metadata: { pactId },
            },
            ctx.ledgerTx,
          );

          for (const winnerId of winnerUserIds) {
            const part = sortedParticipants.find((p) => p.userId === winnerId);
            if (part) {
              await ctx.db
                .update(pactParticipants)
                .set({ payoutAmountVnd: part.stakedAmountVnd + shareVnd })
                .where(eq(pactParticipants.id, part.id));
            }
          }
        }
      }

      await ctx.db
        .update(pacts)
        .set({ status: 'SETTLED', settledAt: now, updatedAt: now })
        .where(eq(pacts.id, pactId));

      await this.notificationsService.notify(
        sortedParticipants.map((p) => ({
          userId: p.userId,
          type: 'PACT_SETTLED' as const,
          payload: { pactId, pactTitle: ctx.pact.title },
        })),
        ctx.db,
      );

      await this.auditLogsService.record(
        {
          actorId: null,
          actorRole: null,
          action: 'PACT_SETTLED',
          entityType: 'PACT',
          entityId: pactId,
          requestId: 'scheduler-cron',
          ipAddress: null,
          metadata: {
            winnersCount: winnerUserIds.length,
            totalForfeitPoolVnd,
          },
        },
        ctx.db,
      );

      return pactId;
    });
  }
}
