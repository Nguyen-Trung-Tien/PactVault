import { Injectable } from '@nestjs/common';
import { and, asc, eq, ilike, or } from 'drizzle-orm';
import { DrizzleService } from '../../../infrastructure/database/drizzle.service';
import { pactTemplates } from '../../../infrastructure/database/schema';
import type { PactTemplateEntity } from '../domain/pact-template.entity';
import type {
  CreateTemplateInput,
  IPactTemplatesRepository,
  ListTemplatesQuery,
} from '../application/ports/pact-templates.repository.port';

@Injectable()
export class DrizzlePactTemplatesRepository implements IPactTemplatesRepository {
  constructor(private readonly drizzle: DrizzleService) {}

  async list(query: ListTemplatesQuery): Promise<PactTemplateEntity[]> {
    const conditions = [eq(pactTemplates.isActive, true)];
    if (query.category) {
      conditions.push(eq(pactTemplates.category, query.category));
    }
    if (query.search && query.search.trim().length > 0) {
      const pattern = `%${query.search.trim()}%`;
      const searchCond = or(
        ilike(pactTemplates.titleVi, pattern),
        ilike(pactTemplates.titleEn, pattern),
        ilike(pactTemplates.slug, pattern),
      );
      if (searchCond) {
        conditions.push(searchCond);
      }
    }

    const rows = await this.drizzle.db
      .select()
      .from(pactTemplates)
      .where(and(...conditions))
      .orderBy(asc(pactTemplates.category), asc(pactTemplates.slug));

    return rows.map((row) => ({
      ...row,
      defaultTermsJson: (row.defaultTermsJson as Record<string, unknown>) ?? {},
    }));
  }

  async findBySlug(slug: string): Promise<PactTemplateEntity | null> {
    const [row] = await this.drizzle.db
      .select()
      .from(pactTemplates)
      .where(eq(pactTemplates.slug, slug))
      .limit(1);
    if (!row) {
      return null;
    }
    return {
      ...row,
      defaultTermsJson: (row.defaultTermsJson as Record<string, unknown>) ?? {},
    };
  }

  async create(input: CreateTemplateInput): Promise<PactTemplateEntity> {
    const [created] = await this.drizzle.db
      .insert(pactTemplates)
      .values({
        slug: input.slug,
        category: input.category,
        titleVi: input.titleVi,
        titleEn: input.titleEn,
        descriptionVi: input.descriptionVi,
        descriptionEn: input.descriptionEn,
        defaultTermsJson: input.defaultTermsJson,
        recommendedStakeVnd: input.recommendedStakeVnd,
        defaultFrequencyHours: input.defaultFrequencyHours,
        isActive: input.isActive ?? true,
      })
      .returning();

    if (!created) {
      throw new Error('Failed to create pact template');
    }

    return {
      ...created,
      defaultTermsJson: (created.defaultTermsJson as Record<string, unknown>) ?? {},
    };
  }
}
