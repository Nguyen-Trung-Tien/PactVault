import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { ScopeGuard } from '../../../common/guards/scope.guard';
import { ClauseRulesService } from '../application/use-cases/clause-rules.service';
import {
  CreateClauseRuleDto,
  ListClauseRulesQueryDto,
  SandboxRuleDto,
  UpdateClauseRuleDto,
} from './dto/clause-rules.dto';

@ApiTags('Clause Rules')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard, ScopeGuard)
export class ClauseRulesController {
  constructor(private readonly clauseRulesService: ClauseRulesService) {}

  @Get('clause-rules')
  @ApiOperation({ summary: 'List clause rules (default activeOnly=true)' })
  async list(@Query() query: ListClauseRulesQueryDto) {
    return this.clauseRulesService.listRules(query.activeOnly);
  }

  @Post('admin/clause-rules')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Create a new clause rule (SUPER_ADMIN only)' })
  async create(@Body() dto: CreateClauseRuleDto) {
    return this.clauseRulesService.createRule(dto);
  }

  @Patch('admin/clause-rules/:id')
  @Roles('SUPER_ADMIN')
  @ApiOperation({ summary: 'Update a clause rule (SUPER_ADMIN only)' })
  async update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UpdateClauseRuleDto,
  ) {
    return this.clauseRulesService.updateRule(id, dto);
  }

  @Post('admin/clause-rules/sandbox')
  @Roles('SUPER_ADMIN')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Test a draft or active rule set against sample termsJson (SUPER_ADMIN only)' })
  async sandbox(@Body() dto: SandboxRuleDto) {
    return this.clauseRulesService.runSandbox(dto.termsJson, dto.rule);
  }
}
