import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../../common/decorators/public.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { ScopeGuard } from '../../../common/guards/scope.guard';
import { PactTemplatesService } from '../application/use-cases/pact-templates.service';
import { CreateTemplateDto, ListTemplatesQueryDto } from './dto/pact-templates.dto';

@ApiTags('Pact Templates')
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard, ScopeGuard)
export class PactTemplatesController {
  constructor(private readonly templatesService: PactTemplatesService) {}

  @Public()
  @Get('templates')
  @ApiOperation({ summary: 'List active bilingual pact templates (Public)' })
  async list(@Query() query: ListTemplatesQueryDto) {
    return this.templatesService.list(query);
  }

  @Post('admin/templates')
  @Roles('SUPER_ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a new pact template (SUPER_ADMIN only)' })
  async create(@Body() dto: CreateTemplateDto) {
    return this.templatesService.create(dto);
  }
}
