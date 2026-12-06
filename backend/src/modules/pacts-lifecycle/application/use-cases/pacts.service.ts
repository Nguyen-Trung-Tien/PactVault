import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AppException } from '../../../../common/exceptions/app.exception';
import type { AuthUser } from '../../../../common/types/auth-user.type';
import {
  CLAUSE_RULES_REPOSITORY,
  type IClauseRulesRepository,
} from '../../../clause-rules/application/ports/clause-rules.repository.port';
import { ClauseScannerEngine } from '../../../clause-scanner/domain/clause-scanner.engine';
import { LedgerService } from '../../../escrow-ledger/application/use-cases/ledger.service';
import { computeTermsHash, generateCheckinDueDates } from '../../domain/pact-lock.helpers';
import { PactStateMachine } from '../../domain/pact-state-machine';
import {
  type CreatePactInput,
  type IPactsRepository,
  type ListPactsQuery,
  type PactDetailRecord,
  type PactParticipantRecord,
  PACTS_REPOSITORY,
  type UpdatePactInput,
} from '../ports/pacts.repository.port';

@Injectable()
export class PactsService {
  private readonly scannerEngine = new ClauseScannerEngine();

  constructor(
    @Inject(PACTS_REPOSITORY) private readonly pactsRepo: IPactsRepository,
    @Inject(CLAUSE_RULES_REPOSITORY) private readonly rulesRepo: IClauseRulesRepository,
    private readonly ledgerService: LedgerService,
  ) {}

  async listMyPacts(userId: string, query: ListPactsQuery) {
    const { items, total } = await this.pactsRepo.listUserPacts(userId, query);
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

  async createPact(input: CreatePactInput): Promise<PactDetailRecord> {
    if (input.endsAt.getTime() <= input.startsAt.getTime()) {
      throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, {
        fields: ['endsAt'],
        reason: 'ENDS_AT_MUST_BE_AFTER_STARTS_AT',
      });
    }
    return this.pactsRepo.createPactWithCreator(input);
  }

  async getPactDetail(pactId: string): Promise<PactDetailRecord> {
    const pact = await this.pactsRepo.findDetailById(pactId);
    if (!pact) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'Pact',
        id: pactId,
      });
    }
    return pact;
  }

  async updatePact(
    pactId: string,
    userId: string,
    input: UpdatePactInput,
  ): Promise<PactDetailRecord> {
    const existing = await this.getPactDetail(pactId);
    if (existing.creatorId !== userId) {
      throw new AppException('AUTH_FORBIDDEN_SCOPE', HttpStatus.FORBIDDEN, {
        resource: 'Pact',
        id: pactId,
      });
    }

    if (existing.status !== 'DRAFT' && existing.status !== 'READY') {
      throw new AppException('PACT_INVALID_TRANSITION', HttpStatus.CONFLICT, {
        from: existing.status,
        to: 'DRAFT',
      });
    }

    const nextStartsAt = input.startsAt ?? existing.startsAt;
    const nextEndsAt = input.endsAt ?? existing.endsAt;
    if (nextEndsAt.getTime() <= nextStartsAt.getTime()) {
      throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, {
        fields: ['endsAt'],
      });
    }

    const termsChanged = input.termsJson !== undefined;
    const nextStatus = existing.status === 'READY' && termsChanged ? 'DRAFT' : existing.status;

    const updated = await this.pactsRepo.updatePact(pactId, {
      ...input,
      status: nextStatus,
      ...(termsChanged ? { pactScore: 0, lastScanFindings: [] } : {}),
    });

    if (!updated) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'Pact',
        id: pactId,
      });
    }
    return updated;
  }

  async inviteParticipants(
    pactId: string,
    userId: string,
    emails: string[],
  ): Promise<PactParticipantRecord[]> {
    const pact = await this.getPactDetail(pactId);
    if (pact.creatorId !== userId) {
      throw new AppException('AUTH_FORBIDDEN_SCOPE', HttpStatus.FORBIDDEN, {
        resource: 'Pact',
        id: pactId,
      });
    }

    if (pact.status !== 'DRAFT' && pact.status !== 'READY') {
      throw new AppException('PACT_INVALID_TRANSITION', HttpStatus.CONFLICT, {
        from: pact.status,
      });
    }

    if (pact.pactType === 'SOLO') {
      throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, {
        fields: ['pactType'],
        reason: 'CANNOT_INVITE_TO_SOLO_PACT',
      });
    }

    const normalized = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
    const usersFound = await this.pactsRepo.findActiveUsersByEmails(normalized);
    if (usersFound.length !== normalized.length) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'User',
        reason: 'ONE_OR_MORE_INVITED_EMAILS_NOT_FOUND',
      });
    }

    return this.pactsRepo.inviteParticipants(
      pactId,
      usersFound.map((u) => u.id),
    );
  }

  async acceptInvitation(pactId: string, userId: string): Promise<PactParticipantRecord> {
    const pact = await this.getPactDetail(pactId);
    if (pact.status !== 'DRAFT' && pact.status !== 'READY') {
      throw new AppException('PACT_INVALID_TRANSITION', HttpStatus.CONFLICT, {
        from: pact.status,
      });
    }

    const participant = pact.participants.find((p) => p.userId === userId);
    if (!participant) {
      throw new AppException('AUTH_FORBIDDEN_SCOPE', HttpStatus.FORBIDDEN, {
        resource: 'Pact',
        id: pactId,
      });
    }

    if (participant.status === 'ACCEPTED' || participant.status === 'STAKED') {
      return participant;
    }

    const updated = await this.pactsRepo.acceptInvitation(pactId, userId);
    if (!updated) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'PactParticipant',
      });
    }
    return updated;
  }

  async cancelPact(pactId: string, userId: string): Promise<PactDetailRecord> {
    const pact = await this.getPactDetail(pactId);
    if (pact.creatorId !== userId) {
      throw new AppException('AUTH_FORBIDDEN_SCOPE', HttpStatus.FORBIDDEN, {
        resource: 'Pact',
        id: pactId,
      });
    }

    PactStateMachine.assertTransition(pact.status, 'CANCELLED');

    if (pact.status !== 'DRAFT' && pact.status !== 'READY') {
      throw new AppException('PACT_INVALID_TRANSITION', HttpStatus.CONFLICT, {
        from: pact.status,
        to: 'CANCELLED',
      });
    }

    const updated = await this.pactsRepo.updatePact(pactId, { status: 'CANCELLED' });
    if (!updated) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'Pact',
        id: pactId,
      });
    }
    return updated;
  }

  async lockPact(
    pactId: string,
    actor: AuthUser,
    idempotencyKey: string,
    requestId: string,
    ipAddress: string | null,
  ): Promise<PactDetailRecord> {
    const activeRules = await this.rulesRepo.list(true);

    await this.pactsRepo.runInTransaction(async (tx) => {
      const pact = await tx.findPactByIdForUpdate(pactId);
      if (!pact) {
        throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
          entity: 'Pact',
          id: pactId,
        });
      }

      if (pact.creatorId !== actor.userId) {
        throw new AppException('AUTH_FORBIDDEN_SCOPE', HttpStatus.FORBIDDEN, {
          resource: 'Pact',
          id: pactId,
        });
      }

      PactStateMachine.assertTransition(pact.status, 'LOCKED');

      // Re-run ClauseScannerEngine before locking to guarantee terms still pass
      const scanResult = this.scannerEngine.analyze(pact.termsJson, activeRules);
      if (!scanResult.passed) {
        throw new AppException('PACT_SCORE_TOO_LOW', HttpStatus.UNPROCESSABLE_ENTITY, {
          currentScore: scanResult.pactScore,
          requiredScore: scanResult.passThreshold,
          findingsCount: scanResult.findings.length,
        });
      }

      const participants = await tx.listParticipants(pactId);
      const minParticipants = pact.pactType === 'SOLO' ? 1 : 2;
      if (participants.length < minParticipants) {
        throw new AppException('PACT_PARTICIPANTS_NOT_READY', HttpStatus.CONFLICT, {
          requiredParticipants: minParticipants,
          currentParticipants: participants.length,
        });
      }

      const unready = participants.filter((p) => p.status !== 'ACCEPTED');
      if (unready.length > 0) {
        throw new AppException('PACT_PARTICIPANTS_NOT_READY', HttpStatus.CONFLICT, {
          pendingUserIds: unready.map((p) => p.userId),
        });
      }

      const now = new Date();
      // Deterministic participant ordering for ledger locking
      const sortedParticipants = [...participants].sort((a, b) =>
        a.userId.localeCompare(b.userId),
      );

      for (const participant of sortedParticipants) {
        const [availableAcc, escrowAcc] = await Promise.all([
          tx.ledgerTx.findUserAccount(participant.userId, 'USER_AVAILABLE'),
          tx.ledgerTx.findUserAccount(participant.userId, 'USER_ESCROW'),
        ]);

        if (!availableAcc || !escrowAcc) {
          throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
            entity: 'LedgerAccount',
            userId: participant.userId,
          });
        }

        await this.ledgerService.executeTransfer(
          {
            idempotencyKey: `${idempotencyKey}:${participant.userId}`,
            txType: 'ESCROW_LOCK',
            referenceType: 'PACT',
            referenceId: pact.id,
            legs: [
              {
                accountId: availableAcc.id,
                direction: 'DEBIT',
                amountVnd: pact.stakeAmountVnd,
              },
              {
                accountId: escrowAcc.id,
                direction: 'CREDIT',
                amountVnd: pact.stakeAmountVnd,
              },
            ],
            metadata: {
              pactId: pact.id,
              userId: participant.userId,
            },
          },
          tx.ledgerTx,
        );

        await tx.markParticipantStaked(participant.id, pact.stakeAmountVnd, now);
      }

      const termsSnapshot = pact.termsJson as Record<string, unknown>;
      const termsHash = computeTermsHash(termsSnapshot);

      await tx.markPactLocked({
        pactId: pact.id,
        termsSnapshot,
        termsHash,
        pactScore: scanResult.pactScore,
        lastScanFindings: scanResult.findings,
        lockedAt: now,
      });

      const dueDates = generateCheckinDueDates(
        pact.startsAt,
        pact.endsAt,
        pact.checkinFrequencyHours,
      );

      const checkinRows: Array<{
        pactId: string;
        participantId: string;
        sequenceNo: number;
        dueAt: Date;
      }> = [];

      for (const participant of sortedParticipants) {
        dueDates.forEach((dueAt, idx) => {
          checkinRows.push({
            pactId: pact.id,
            participantId: participant.id,
            sequenceNo: idx + 1,
            dueAt,
          });
        });
      }

      if (checkinRows.length > 0) {
        await tx.insertCheckins(checkinRows);
      }

      await tx.insertAuditLog({
        actorId: actor.userId,
        actorRole: actor.role,
        action: 'PACT_LOCKED',
        entityType: 'PACT',
        entityId: pact.id,
        requestId,
        ipAddress,
        metadata: {
          termsHash,
          pactScore: scanResult.pactScore,
          stakeAmountVnd: pact.stakeAmountVnd,
          participantCount: sortedParticipants.length,
        },
      });
    });

    return this.getPactDetail(pactId);
  }
}
