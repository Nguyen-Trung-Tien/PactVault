import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import type { DisputeStatus, DisputeVerdict } from '../../domain/dispute-verdict';

const DISPUTE_STATUSES: readonly DisputeStatus[] = [
  'OPEN',
  'UNDER_REVIEW',
  'RESOLVED_UPHELD',
  'RESOLVED_PENALIZED',
  'RESOLVED_CANCELLED',
];

const DISPUTE_VERDICTS: readonly DisputeVerdict[] = [
  'RESOLVED_UPHELD',
  'RESOLVED_PENALIZED',
  'RESOLVED_CANCELLED',
];

export class ListDisputesQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @ApiPropertyOptional({ enum: DISPUTE_STATUSES })
  @IsOptional()
  @IsIn(DISPUTE_STATUSES)
  status?: DisputeStatus;
}

export class SubmitRebuttalDto {
  @ApiProperty({ example: 'Here is the original Strava GPX export and timestamped photo.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  note!: string;

  @ApiPropertyOptional({ example: 'checkins/00000000-0000-0000-0000-000000000000/rebuttal.png' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  storageKey?: string;
}

export class DryRunVerdictDto {
  @ApiProperty({ enum: DISPUTE_VERDICTS, example: 'RESOLVED_PENALIZED' })
  @IsIn(DISPUTE_VERDICTS)
  verdict!: DisputeVerdict;
}

export class ResolveDisputeDto {
  @ApiProperty({ enum: DISPUTE_VERDICTS, example: 'RESOLVED_PENALIZED' })
  @IsIn(DISPUTE_VERDICTS)
  verdict!: DisputeVerdict;

  @ApiProperty({
    minLength: 20,
    example: 'EXIF metadata and GPS log do not match the required 5km outdoor route.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  resolutionReason!: string;
}
