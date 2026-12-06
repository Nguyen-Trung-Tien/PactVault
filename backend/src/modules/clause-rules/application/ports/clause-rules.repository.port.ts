import type { ClauseRuleDefinition, RuleSeverity, RuleType } from '../../../clause-scanner/domain/clause-scanner.engine';

export const CLAUSE_RULES_REPOSITORY = Symbol('CLAUSE_RULES_REPOSITORY');

export interface CreateClauseRuleInput {
  code: string;
  ruleType: RuleType;
  severity: RuleSeverity;
  weight: number;
  pattern: string;
  targetField: string;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  suggestionVi: string;
  suggestionEn: string;
  isActive?: boolean;
}

export type UpdateClauseRuleInput = Partial<Omit<CreateClauseRuleInput, 'code'>>;

export interface IClauseRulesRepository {
  list(activeOnly: boolean): Promise<ClauseRuleDefinition[]>;
  findById(id: string): Promise<ClauseRuleDefinition | null>;
  findByCode(code: string): Promise<ClauseRuleDefinition | null>;
  create(input: CreateClauseRuleInput): Promise<ClauseRuleDefinition>;
  update(id: string, input: UpdateClauseRuleInput): Promise<ClauseRuleDefinition | null>;
}
