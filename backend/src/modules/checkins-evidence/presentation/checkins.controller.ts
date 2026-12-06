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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequireScope } from '../../../common/decorators/scope.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { ScopeGuard } from '../../../common/guards/scope.guard';
import type { RequestWithId } from '../../../common/middleware/request-id.middleware';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { CheckinsService } from '../application/use-cases/checkins.service';
import {
  CreateUploadUrlDto,
  FlagCheckinDto,
  ListCheckinsQueryDto,
  SubmitCheckinDto,
} from './dto/checkins.dto';

@ApiTags('Check-ins & Evidence')
@ApiBearerAuth()
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard, ScopeGuard)
export class CheckinsController {
  constructor(private readonly checkinsService: CheckinsService) {}

  @Get('pacts/:id/checkins')
  @RequireScope('PACT_PARTICIPANT_OR_ARBITRATOR')
  @ApiOperation({ summary: 'List check-ins for a pact' })
  async listByPact(
    @Param('id', new ParseUUIDPipe()) pactId: string,
    @Query() query: ListCheckinsQueryDto,
  ) {
    return this.checkinsService.listPactCheckins(pactId, query.status);
  }

  @Post('checkins/:id/upload-url')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Generate a 5-minute signed local upload URL for check-in evidence' })
  async createUploadUrl(
    @Param('id', new ParseUUIDPipe()) checkinId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateUploadUrlDto,
  ) {
    return this.checkinsService.createUploadUrl(checkinId, user.userId, dto);
  }

  @Post('checkins/:id/submit')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Submit check-in evidence within pact timezone & grace window' })
  async submit(
    @Param('id', new ParseUUIDPipe()) checkinId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: SubmitCheckinDto,
  ) {
    return this.checkinsService.submitCheckin(checkinId, user.userId, dto);
  }

  @Post('checkins/:id/flag')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Flag peer check-in as fraudulent, freeze escrow, and open dispute' })
  async flag(
    @Param('id', new ParseUUIDPipe()) checkinId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: FlagCheckinDto,
    @Req() req: RequestWithId,
  ) {
    return this.checkinsService.flagCheckin(
      checkinId,
      user,
      dto.reason,
      req.requestId ?? 'unknown',
      req.ip ?? null,
    );
  }
}
