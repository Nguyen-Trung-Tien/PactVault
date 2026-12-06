import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { ScopeGuard } from '../../../common/guards/scope.guard';
import { AuditLogsService } from '../application/use-cases/audit-logs.service';
import { ListAuditLogsQueryDto } from './dto/audit-logs.dto';

@ApiTags('Audit & Observability')
@ApiBearerAuth()
@Controller('admin/audit-logs')
@UseGuards(JwtAuthGuard, RolesGuard, ScopeGuard)
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @Roles('ARBITRATOR', 'SUPER_ADMIN')
  @ApiOperation({ summary: 'List paginated immutable audit logs (ARBITRATOR / SUPER_ADMIN)' })
  async list(@Query() query: ListAuditLogsQueryDto) {
    return this.auditLogsService.listAdminAuditLogs({
      page: query.page,
      limit: query.limit,
      actorId: query.actorId,
      entityType: query.entityType,
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
    });
  }
}
