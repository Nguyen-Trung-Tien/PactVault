import { Controller, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { ScopeGuard } from '../../../common/guards/scope.guard';
import { SettlementSchedulerService } from '../application/use-cases/settlement-scheduler.service';

@ApiTags('Scheduler')
@ApiBearerAuth()
@Controller('admin/scheduler')
@UseGuards(JwtAuthGuard, RolesGuard, ScopeGuard)
@Roles('SUPER_ADMIN')
export class SchedulerController {
  constructor(private readonly schedulerService: SettlementSchedulerService) {}

  @Post('trigger')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Manually trigger a settlement scheduler cycle (SUPER_ADMIN only)' })
  async trigger() {
    return this.schedulerService.runCycle();
  }
}
