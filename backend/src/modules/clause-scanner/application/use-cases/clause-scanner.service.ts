import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { AppException } from '../../../../common/exceptions/app.exception';
import { DrizzleService } from '../../../../infrastructure/database/drizzle.service';
import { pacts } from '../../../../infrastructure/database/schema';
import {
  CLAUSE_RULES_REPOSITORY,
  type IClauseRulesRepository,
} from '../../../clause-rules/application/ports/clause-rules.repository.port';
import {
  ClauseScannerEngine,
  type PactTermsInput,
  type ScanAnalysisResult,
} from '../../domain/clause-scanner.engine';

@Injectable()
export class ClauseScannerService {
  private readonly engine = new ClauseScannerEngine();

  constructor(
    @Inject(CLAUSE_RULES_REPOSITORY) private readonly rulesRepo: IClauseRulesRepository,
    private readonly drizzle: DrizzleService,
  ) {}

  async scan(
    termsJson: PactTermsInput,
    pactId?: string,
    userId?: string,
  ): Promise<ScanAnalysisResult> {
    const activeRules = await this.rulesRepo.list(true);
    const result = this.engine.analyze(termsJson, activeRules);

    if (pactId) {
      if (!userId) {
        throw new AppException('AUTH_INVALID_CREDENTIALS', HttpStatus.UNAUTHORIZED);
      }

      const [pact] = await this.drizzle.db
        .select({ id: pacts.id, creatorId: pacts.creatorId, status: pacts.status })
        .from(pacts)
        .where(and(eq(pacts.id, pactId), isNull(pacts.deletedAt)))
        .limit(1);

      if (!pact) {
        throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
          entity: 'Pact',
          id: pactId,
        });
      }

      if (pact.creatorId !== userId) {
        throw new AppException('AUTH_FORBIDDEN_SCOPE', HttpStatus.FORBIDDEN, {
          resource: 'Pact',
          id: pactId,
        });
      }

      if (pact.status === 'DRAFT' || pact.status === 'SCANNING' || pact.status === 'READY') {
        const nextStatus = result.passed ? 'READY' : 'DRAFT';
        await this.drizzle.db
          .update(pacts)
          .set({
            termsJson,
            pactScore: result.pactScore,
            lastScanFindings: result.findings,
            status: nextStatus,
            updatedAt: new Date(),
          })
          .where(eq(pacts.id, pactId));
      }
    }

    return result;
  }
}
