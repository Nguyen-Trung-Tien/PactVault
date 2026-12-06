import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type {
  PactTermsInput,
  RuleSeverity,
  RuleType,
} from '../../../clause-scanner/domain/clause-scanner.engine';

const RULE_TYPES: RuleType[] = [
  'REGEX_FORBIDDEN',
  'KEYWORD_AMBIGUOUS',
  'REQUIRED_METRIC',
  'TIMEZONE_MISSING',
  'ASYMMETRIC_PENALTY',
];

const RULE_SEVERITIES: RuleSeverity[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

export class ListClauseRulesQueryDto {
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  activeOnly = true;
}

export class CreateClauseRuleDto {
  @ApiProperty({ example: 'RULE_CUSTOM_NO_GAMBLING', maxLength: 64 })
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  code!: string;

  @ApiProperty({ enum: RULE_TYPES })
  @IsIn(RULE_TYPES)
  ruleType!: RuleType;

  @ApiProperty({ enum: RULE_SEVERITIES })
  @IsIn(RULE_SEVERITIES)
  severity!: RuleSeverity;

  @ApiProperty({ minimum: 1, maximum: 50, example: 20 })
  @IsInt()
  @Min(1)
  @Max(50)
  weight!: number;

  @ApiProperty({ example: '\\b(cá cược|gamble)\\b' })
  @IsString()
  @MinLength(1)
  pattern!: string;

  @ApiProperty({ example: 'objective', maxLength: 64 })
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  targetField!: string;

  @ApiProperty({ maxLength: 200 })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  titleVi!: string;

  @ApiProperty({ maxLength: 200 })
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  titleEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  descriptionVi!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  descriptionEn!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  suggestionVi!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  suggestionEn!: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateClauseRuleDto extends PartialType(CreateClauseRuleDto) {}

export class SandboxRuleDto {
  @ApiPropertyOptional({ type: CreateClauseRuleDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateClauseRuleDto)
  rule?: CreateClauseRuleDto;

  @ApiProperty({
    example: {
      objective: 'Run 5km outdoors 5 times per week',
      evidenceSpec: 'Strava GPS screenshot with date and pace',
      penaltyClause: 'Missing more than 1 check-in forfeits stake',
      gracePeriodMinutes: 30,
      timezone: 'Asia/Ho_Chi_Minh',
    },
  })
  @IsObject()
  termsJson!: PactTermsInput;
}
