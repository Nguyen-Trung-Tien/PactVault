import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AppException } from '../../../../common/exceptions/app.exception';
import type { PactTemplateEntity } from '../../domain/pact-template.entity';
import {
  type CreateTemplateInput,
  type IPactTemplatesRepository,
  type ListTemplatesQuery,
  PACT_TEMPLATES_REPOSITORY,
} from '../ports/pact-templates.repository.port';

@Injectable()
export class PactTemplatesService {
  constructor(
    @Inject(PACT_TEMPLATES_REPOSITORY) private readonly templatesRepo: IPactTemplatesRepository,
  ) {}

  async list(query: ListTemplatesQuery): Promise<PactTemplateEntity[]> {
    return this.templatesRepo.list(query);
  }

  async create(input: CreateTemplateInput): Promise<PactTemplateEntity> {
    const existing = await this.templatesRepo.findBySlug(input.slug.trim());
    if (existing) {
      throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, {
        fields: ['slug'],
        reason: 'TEMPLATE_SLUG_ALREADY_EXISTS',
      });
    }
    return this.templatesRepo.create({
      ...input,
      slug: input.slug.trim(),
    });
  }
}
