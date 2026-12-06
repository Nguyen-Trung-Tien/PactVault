import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { PactTermsInput } from '../../../clause-scanner/domain/clause-scanner.engine';
import type { PactStatus, PactType } from '../../domain/pact-state-machine';

const PACT_TYPES: PactType[] = ['SOLO', 'BILATERAL', 'GROUP'];
const PACT_STATUSES: PactStatus[] = [
  'DRAFT',
  'SCANNING',
  'READY',
  'LOCKED',
  'ACTIVE',
  'DISPUTED',
  'SETTLING',
  'SETTLED',
  'CANCELLED',
];

export class ListPactsQueryDto {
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

  @ApiPropertyOptional({ enum: PACT_STATUSES })
  @IsOptional()
  @IsIn(PACT_STATUSES)
  status?: PactStatus;

  @ApiPropertyOptional({ enum: PACT_TYPES })
  @IsOptional()
  @IsIn(PACT_TYPES)
  type?: PactType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class CreatePactDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  templateId?: string;

  @ApiProperty({ example: '30-Day 5km Running Challenge', minLength: 3, maxLength: 200 })
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title!: string;

  @ApiProperty({ enum: PACT_TYPES, example: 'SOLO' })
  @IsIn(PACT_TYPES)
  pactType!: PactType;

  @ApiProperty({ minimum: 10000, example: 500000 })
  @IsInt()
  @Min(10_000)
  stakeAmountVnd!: number;

  @ApiProperty({ example: 'Asia/Ho_Chi_Minh', maxLength: 64 })
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  timezone!: string;

  @ApiProperty({ minimum: 1, example: 24 })
  @IsInt()
  @Min(1)
  checkinFrequencyHours!: number;

  @ApiProperty({ minimum: 0, example: 1 })
  @IsInt()
  @Min(0)
  maxMissedCheckins!: number;

  @ApiProperty({ example: '2026-12-10T00:00:00.000Z' })
  @IsDateString()
  startsAt!: string;

  @ApiProperty({ example: '2026-12-20T00:00:00.000Z' })
  @IsDateString()
  endsAt!: string;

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

export class UpdatePactDto extends PartialType(CreatePactDto) {}

export class InviteParticipantsDto {
  @ApiProperty({ type: [String], example: ['friend@pactvault.local'] })
  @IsArray()
  @ArrayMinSize(1)
  @IsEmail({}, { each: true })
  emails!: string[];
}
