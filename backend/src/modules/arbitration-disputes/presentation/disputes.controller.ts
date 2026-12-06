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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { ScopeGuard } from '../../../common/guards/scope.guard';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { ArbitrationService } from '../application/use-cases/arbitration.service';
import { ListDisputesQueryDto, SubmitRebuttalDto } from './dto/arbitration.dto';

@ApiTags('Disputes')
@ApiBearerAuth()
@Controller('disputes')
@UseGuards(JwtAuthGuard, RolesGuard, ScopeGuard)
export class DisputesController {
  constructor(private readonly arbitrationService: ArbitrationService) {}

  @Get('mine')
  @ApiOperation({ summary: 'List disputes involving the authenticated user' })
  async listMine(@CurrentUser() user: AuthUser, @Query() query: ListDisputesQueryDto) {
    return this.arbitrationService.listMyDisputes(user.userId, query);
  }

  @Post(':id/rebuttal')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Submit rebuttal note and optional evidence to an open dispute' })
  async submitRebuttal(
    @Param('id', new ParseUUIDPipe()) disputeId: string,
    @CurrentUser() user: AuthUser,
    @Body() dto: SubmitRebuttalDto,
  ) {
    return this.arbitrationService.submitRebuttal(disputeId, user.userId, dto);
  }
}
