import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { sql } from 'drizzle-orm';
import { AppException } from '../exceptions/app.exception';
import { DrizzleService } from '../../infrastructure/database/drizzle.service';

export interface HealthStatusDto {
  status: 'ok';
  db: 'connected';
  timestamp: string;
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly drizzleService: DrizzleService) {}

  @Get()
  @ApiOperation({ summary: 'Check API and PostgreSQL health' })
  @ApiResponse({ status: 200, description: 'Service and database are healthy' })
  async check(): Promise<HealthStatusDto> {
    try {
      await this.drizzleService.db.execute(sql`SELECT 1`);
      return {
        status: 'ok',
        db: 'connected',
        timestamp: new Date().toISOString(),
      };
    } catch {
      throw new AppException('SERVICE_UNAVAILABLE', HttpStatus.SERVICE_UNAVAILABLE, {
        db: 'disconnected',
      });
    }
  }
}
