import { Body, Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { OptionalCurrentUser } from '../../../common/decorators/current-user.decorator';
import { OptionalAuth } from '../../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { ScopeGuard } from '../../../common/guards/scope.guard';
import type { AuthUser } from '../../../common/types/auth-user.type';
import { ClauseScannerService } from '../application/use-cases/clause-scanner.service';
import { ScanClausesDto } from './dto/clause-scanner.dto';

@ApiTags('Clause Scanner')
@Controller('clause-scanner')
@UseGuards(JwtAuthGuard, RolesGuard, ScopeGuard)
export class ClauseScannerController {
  constructor(private readonly scannerService: ClauseScannerService) {}

  @OptionalAuth()
  @Post('scan')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 15, ttl: 60_000 } })
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Analyze pact termsJson against active clause rules (Guest rate-limited or Auth)',
  })
  async scan(@Body() dto: ScanClausesDto, @OptionalCurrentUser() user?: AuthUser) {
    return this.scannerService.scan(dto.termsJson, dto.pactId, user?.userId);
  }
}
