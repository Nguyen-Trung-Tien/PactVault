import type { PactTemplateEntity } from '../../domain/pact-template.entity';

export const PACT_TEMPLATES_REPOSITORY = Symbol('PACT_TEMPLATES_REPOSITORY');

export interface ListTemplatesQuery {
  category?: string;
  search?: string;
}

export interface CreateTemplateInput {
  slug: string;
  category: string;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  defaultTermsJson: Record<string, unknown>;
  recommendedStakeVnd: number;
  defaultFrequencyHours: number;
  isActive?: boolean;
}

export interface IPactTemplatesRepository {
  list(query: ListTemplatesQuery): Promise<PactTemplateEntity[]>;
  findBySlug(slug: string): Promise<PactTemplateEntity | null>;
  create(input: CreateTemplateInput): Promise<PactTemplateEntity>;
}
