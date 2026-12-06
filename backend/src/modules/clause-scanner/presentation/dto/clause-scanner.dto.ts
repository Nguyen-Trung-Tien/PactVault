import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsObject, IsOptional, IsUUID } from 'class-validator';
import type { PactTermsInput } from '../../domain/clause-scanner.engine';

export class ScanClausesDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  pactId?: string;

  @ApiProperty({
    example: {
      objective: 'Run 5km outdoors at least 5 times per week',
      evidenceSpec: 'Strava GPS screenshot showing date, distance >= 5.0km, and pace',
      verificationMethod: 'PEER_AND_EXIF_CHECK',
      penaltyClause: 'Missing more than 1 check-in forfeits 100% of stake to completers',
      gracePeriodMinutes: 30,
      timezone: 'Asia/Ho_Chi_Minh',
    },
  })
  @IsObject()
  termsJson!: PactTermsInput;
}
