import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { IdempotencyKey } from '../../../common/decorators/idempotency-key.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { ScopeGuard } from '../../../common/guards/scope.guard';
import type { RequestWithId } from '../../../common/middleware/request-id.middleware';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { ArbitrationService } from '../application/use-cases/arbitration.service';
import { DryRunVerdictDto, ListDisputesQueryDto, ResolveDisputeDto } from './dto/arbitration.dto';

@ApiTags('Arbitration War Room')
@ApiBearerAuth()
@Controller('admin/arbitration')
@UseGuards(JwtAuthGuard, RolesGuard, ScopeGuard)
@Roles('ARBITRATOR', 'SUPER_ADMIN')
export class ArbitrationController {
  constructor(private readonly arbitrationService: ArbitrationService) {}

  @Get('queue')
  @ApiOperation({ summary: 'List arbitration queue sorted by SLA deadline (ARBITRATOR / SUPER_ADMIN)' })
  async queue(@Query() query: ListDisputesQueryDto) {
    return this.arbitrationService.getQueue(query);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get War Room detail: termsSnapshot, evidence + rebuttals, and participant stakes',
  })
  async getDetail(
    @Param('id', new ParseUUIDPipe()) disputeId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.arbitrationService.getWarRoom(disputeId, user);
  }

  @Post(':id/dry-run')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Simulate financial & status impact of a verdict without DB writes' })
  async dryRun(
    @Param('id', new ParseUUIDPipe()) disputeId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: DryRunVerdictDto,
  ) {
    return this.arbitrationService.dryRun(disputeId, user, dto.verdict);
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({
    summary: 'Execute arbitration verdict atomically with LedgerService, trustScore, notifications, and audit logs',
  })
  async resolve(
    @Param('id', new ParseUUIDPipe()) disputeId: string,
    @CurrentUser() user: AuthUser,
    @IdempotencyKey() idempotencyKey: string,
    @Body() dto: ResolveDisputeDto,
    @Req() req: RequestWithId,
  ) {
    return this.arbitrationService.resolve(
      disputeId,
      user,
      dto,
      idempotencyKey,
      req.requestId ?? 'unknown',
      req.ip ?? null,
    );
  }
}
