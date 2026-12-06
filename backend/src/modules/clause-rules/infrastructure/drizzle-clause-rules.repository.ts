import { Injectable } from '@nestjs/common';
import { asc, eq, sql } from 'drizzle-orm';
import { DrizzleService } from '../../../infrastructure/database/drizzle.service';
import { clauseRules } from '../../../infrastructure/database/schema';
import type { ClauseRuleDefinition } from '../../clause-scanner/domain/clause-scanner.engine';
import type {
  CreateClauseRuleInput,
  IClauseRulesRepository,
  UpdateClauseRuleInput,
} from '../application/ports/clause-rules.repository.port';

@Injectable()
export class DrizzleClauseRulesRepository implements IClauseRulesRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async list(activeOnly: boolean): Promise<ClauseRuleDefinition[]> {
    const query = this.drizzle.db.select().from(clauseRules);
    if (activeOnly) {
      return query.where(eq(clauseRules.isActive, true)).orderBy(asc(clauseRules.code));
    }
    return query.orderBy(asc(clauseRules.code));
  }

  async findById(id: string): Promise<ClauseRuleDefinition | null> {
    const [row] = await this.drizzle.db
      .select()
      .from(clauseRules)
      .where(eq(clauseRules.id, id))
      .limit(1);
    return row ?? null;
  }

  async findByCode(code: string): Promise<ClauseRuleDefinition | null> {
    const [row] = await this.drizzle.db
      .select()
      .from(clauseRules)
      .where(eq(clauseRules.code, code))
      .limit(1);
    return row ?? null;
  }

  async create(input: CreateClauseRuleInput): Promise<ClauseRuleDefinition> {
    const [created] = await this.drizzle.db
      .insert(clauseRules)
      .values({
        code: input.code,
        ruleType: input.ruleType,
        severity: input.severity,
        weight: input.weight,
        pattern: input.pattern,
        targetField: input.targetField,
        titleVi: input.titleVi,
        titleEn: input.titleEn,
        descriptionVi: input.descriptionVi,
        descriptionEn: input.descriptionEn,
        suggestionVi: input.suggestionVi,
        suggestionEn: input.suggestionEn,
        isActive: input.isActive ?? true,
      })
      .returning();

    if (!created) {
      throw new Error('Failed to create clause rule');
    }
    return created;
  }

  async update(id: string, input: UpdateClauseRuleInput): Promise<ClauseRuleDefinition | null> {
    const [updated] = await this.drizzle.db
      .update(clauseRules)
      .set({
        ...(input.ruleType !== undefined ? { ruleType: input.ruleType } : {}),
        ...(input.severity !== undefined ? { severity: input.severity } : {}),
        ...(input.weight !== undefined ? { weight: input.weight } : {}),
        ...(input.pattern !== undefined ? { pattern: input.pattern } : {}),
        ...(input.targetField !== undefined ? { targetField: input.targetField } : {}),
        ...(input.titleVi !== undefined ? { titleVi: input.titleVi } : {}),
        ...(input.titleEn !== undefined ? { titleEn: input.titleEn } : {}),
        ...(input.descriptionVi !== undefined ? { descriptionVi: input.descriptionVi } : {}),
        ...(input.descriptionEn !== undefined ? { descriptionEn: input.descriptionEn } : {}),
        ...(input.suggestionVi !== undefined ? { suggestionVi: input.suggestionVi } : {}),
        ...(input.suggestionEn !== undefined ? { suggestionEn: input.suggestionEn } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        version: sql`${clauseRules.version} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(clauseRules.id, id))
      .returning();
    return updated ?? null;
  }
}
