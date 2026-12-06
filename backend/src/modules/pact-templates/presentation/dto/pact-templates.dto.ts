import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class ListTemplatesQueryDto {
  @ApiPropertyOptional({ example: 'FITNESS' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  category?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class CreateTemplateDto {
  @ApiProperty({ example: 'daily-reading-30m', maxLength: 100 })
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  slug!: string;

  @ApiProperty({ example: 'LEARNING', maxLength: 64 })
  @IsString()
  @MinLength(2)
  @MaxLength(64)
  category!: string;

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
  @IsObject()
  defaultTermsJson!: Record<string, unknown>;

  @ApiProperty({ minimum: 10000, example: 500000 })
  @IsInt()
  @Min(10_000)
  recommendedStakeVnd!: number;

  @ApiProperty({ minimum: 1, example: 24 })
  @IsInt()
  @Min(1)
  defaultFrequencyHours!: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
