import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AppException } from '../../../../common/exceptions/app.exception';
import {
  assertValidRulePattern,
  type ClauseRuleDefinition,
  ClauseScannerEngine,
  type PactTermsInput,
  type ScanAnalysisResult,
} from '../../../clause-scanner/domain/clause-scanner.engine';
import {
  CLAUSE_RULES_REPOSITORY,
  type CreateClauseRuleInput,
  type IClauseRulesRepository,
  type UpdateClauseRuleInput,
} from '../ports/clause-rules.repository.port';

@Injectable()
export class ClauseRulesService {
  private readonly engine = new ClauseScannerEngine();

  constructor(
    @Inject(CLAUSE_RULES_REPOSITORY) private readonly rulesRepo: IClauseRulesRepository,
  ) {}

  async listRules(activeOnly: boolean): Promise<ClauseRuleDefinition[]> {
    return this.rulesRepo.list(activeOnly);
  }

  async createRule(input: CreateClauseRuleInput): Promise<ClauseRuleDefinition> {
    assertValidRulePattern(input.pattern);

    const existing = await this.rulesRepo.findByCode(input.code.trim());
    if (existing) {
      throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, {
        fields: ['code'],
        reason: 'RULE_CODE_ALREADY_EXISTS',
      });
    }

    return this.rulesRepo.create({
      ...input,
      code: input.code.trim(),
    });
  }

  async updateRule(id: string, input: UpdateClauseRuleInput): Promise<ClauseRuleDefinition> {
    if (input.pattern !== undefined) {
      assertValidRulePattern(input.pattern);
    }

    const updated = await this.rulesRepo.update(id, input);
    if (!updated) {
      throw new AppException('RESOURCE_NOT_FOUND', HttpStatus.NOT_FOUND, {
        entity: 'ClauseRule',
        id,
      });
    }
    return updated;
  }

  async runSandbox(
    termsJson: PactTermsInput,
    draftRule?: CreateClauseRuleInput,
  ): Promise<ScanAnalysisResult> {
    const activeRules = await this.rulesRepo.list(true);

    if (draftRule) {
      assertValidRulePattern(draftRule.pattern);
      const syntheticRule: ClauseRuleDefinition = {
        id: 'sandbox-draft-rule',
        code: draftRule.code.trim(),
        ruleType: draftRule.ruleType,
        severity: draftRule.severity,
        weight: draftRule.weight,
        pattern: draftRule.pattern,
        targetField: draftRule.targetField,
        titleVi: draftRule.titleVi,
        titleEn: draftRule.titleEn,
        descriptionVi: draftRule.descriptionVi,
        descriptionEn: draftRule.descriptionEn,
        suggestionVi: draftRule.suggestionVi,
        suggestionEn: draftRule.suggestionEn,
        isActive: draftRule.isActive ?? true,
        version: 1,
      };
      const merged = [
        ...activeRules.filter((r) => r.code !== syntheticRule.code),
        syntheticRule,
      ];
      return this.engine.analyze(termsJson, merged);
    }

    return this.engine.analyze(termsJson, activeRules);
  }
}
