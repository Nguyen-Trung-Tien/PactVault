import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { ALLOWED_EVIDENCE_MIME_TYPES, MAX_EVIDENCE_SIZE_BYTES } from '../../domain/checkin-rules';
import type { CheckinStatus } from '../../application/ports/checkins.repository.port';

const CHECKIN_STATUSES: readonly CheckinStatus[] = [
  'PENDING',
  'SUBMITTED',
  'VERIFIED',
  'FLAGGED',
  'REJECTED',
  'MISSED',
];

export class ListCheckinsQueryDto {
  @ApiPropertyOptional({ enum: CHECKIN_STATUSES })
  @IsOptional()
  @IsIn(CHECKIN_STATUSES)
  status?: CheckinStatus;
}

export class CreateUploadUrlDto {
  @ApiProperty({ enum: ALLOWED_EVIDENCE_MIME_TYPES, example: 'image/png' })
  @IsIn(ALLOWED_EVIDENCE_MIME_TYPES)
  mimeType!: string;

  @ApiProperty({ minimum: 1, maximum: MAX_EVIDENCE_SIZE_BYTES, example: 102400 })
  @IsInt()
  @Min(1)
  @Max(MAX_EVIDENCE_SIZE_BYTES)
  sizeBytes!: number;
}

export class SubmitCheckinDto {
  @ApiProperty({ example: 'checkins/00000000-0000-0000-0000-000000000000/file.png' })
  @IsString()
  @MinLength(5)
  @MaxLength(512)
  storageKey!: string;

  @ApiProperty({ enum: ALLOWED_EVIDENCE_MIME_TYPES, example: 'image/png' })
  @IsIn(ALLOWED_EVIDENCE_MIME_TYPES)
  mimeType!: string;

  @ApiPropertyOptional({ maxLength: 1000, example: 'Completed 5.2km morning run' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class FlagCheckinDto {
  @ApiProperty({ minLength: 10, maxLength: 1000, example: 'Screenshot timestamp appears edited' })
  @IsString()
  @MinLength(10)
  @MaxLength(1000)
  reason!: string;
}
