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
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { IdempotencyKey } from '../../../common/decorators/idempotency-key.decorator';
import { RequireScope } from '../../../common/decorators/scope.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { ScopeGuard } from '../../../common/guards/scope.guard';
import type { RequestWithId } from '../../../common/middleware/request-id.middleware';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { PactsService } from '../application/use-cases/pacts.service';
import {
  CreatePactDto,
  InviteParticipantsDto,
  ListPactsQueryDto,
  UpdatePactDto,
} from './dto/pacts.dto';

@ApiTags('Pacts')
@ApiBearerAuth()
@Controller('pacts')
@UseGuards(JwtAuthGuard, RolesGuard, ScopeGuard)
export class PactsController {
  constructor(private readonly pactsService: PactsService) {}

  @Get()
  @ApiOperation({ summary: 'List pacts created by or participated in by the authenticated user' })
  async list(@CurrentUser() user: AuthUser, @Query() query: ListPactsQueryDto) {
    return this.pactsService.listMyPacts(user.userId, query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new draft pact (creator auto-added as ACCEPTED)' })
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreatePactDto) {
    return this.pactsService.createPact({
      creatorId: user.userId,
      templateId: dto.templateId,
      title: dto.title,
      pactType: dto.pactType,
      stakeAmountVnd: dto.stakeAmountVnd,
      timezone: dto.timezone,
      checkinFrequencyHours: dto.checkinFrequencyHours,
      maxMissedCheckins: dto.maxMissedCheckins,
      startsAt: new Date(dto.startsAt),
      endsAt: new Date(dto.endsAt),
      termsJson: dto.termsJson,
    });
  }

  @Get(':id')
  @RequireScope('PACT_PARTICIPANT_OR_ARBITRATOR')
  @ApiOperation({ summary: 'Get pact detail including immutable termsSnapshot and termsHash' })
  async getDetail(@Param('id', new ParseUUIDPipe()) pactId: string) {
    return this.pactsService.getPactDetail(pactId);
  }

  @Patch(':id')
  @RequireScope('PACT_CREATOR')
  @ApiOperation({ summary: 'Update a DRAFT or READY pact (Creator only)' })
  async update(
    @Param('id', new ParseUUIDPipe()) pactId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdatePactDto,
  ) {
    return this.pactsService.updatePact(pactId, user.userId, {
      title: dto.title,
      stakeAmountVnd: dto.stakeAmountVnd,
      timezone: dto.timezone,
      checkinFrequencyHours: dto.checkinFrequencyHours,
      maxMissedCheckins: dto.maxMissedCheckins,
      startsAt: dto.startsAt ? new Date(dto.startsAt) : undefined,
      endsAt: dto.endsAt ? new Date(dto.endsAt) : undefined,
      termsJson: dto.termsJson,
    });
  }

  @Post(':id/invite')
  @RequireScope('PACT_CREATOR')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Invite users by email to a BILATERAL or GROUP pact' })
  async invite(
    @Param('id', new ParseUUIDPipe()) pactId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: InviteParticipantsDto,
  ) {
    return this.pactsService.inviteParticipants(pactId, user.userId, dto.emails);
  }

  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accept invitation to participate in a pact' })
  async accept(
    @Param('id', new ParseUUIDPipe()) pactId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.pactsService.acceptInvitation(pactId, user.userId);
  }

  @Post(':id/lock')
  @RequireScope('PACT_CREATOR')
  @HttpCode(HttpStatus.OK)
  @ApiHeader({ name: 'Idempotency-Key', required: true })
  @ApiOperation({
    summary: 'Verify ClauseScanner >= 80, freeze termsSnapshot + SHA-256, lock escrow, and generate check-ins',
  })
  async lock(
    @Param('id', new ParseUUIDPipe()) pactId: string,
    @CurrentUser() user: AuthUser,
    @IdempotencyKey() idempotencyKey: string,
    @Req() req: RequestWithId,
  ) {
    return this.pactsService.lockPact(
      pactId,
      user,
      idempotencyKey,
      req.requestId ?? 'unknown',
      req.ip ?? null,
    );
  }

  @Post(':id/cancel')
  @RequireScope('PACT_CREATOR')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel a DRAFT or READY pact (Creator only)' })
  async cancel(
    @Param('id', new ParseUUIDPipe()) pactId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.pactsService.cancelPact(pactId, user.userId);
  }
}
