import { PartialType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDefined,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { IsDateOnly } from '~/common/decorators/is-date-only.decorator';
import { OlympiadStatus } from '../entities/olympiad.entity';

export class CreateOlympiadDto {
  @IsDefined()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title: string;

  @IsDefined()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  organiser: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  subject?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(500)
  website?: string;

  @IsDefined()
  @IsDateOnly()
  examDate: string;

  @IsDefined()
  @IsDateOnly()
  registrationDeadline: string;

  /** Per student, minor units (paise); 0 = free. */
  @IsDefined()
  @IsInt()
  @Min(0)
  @Max(100_000_00)
  fee: number;

  @IsDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  sectionIds: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('4', { each: true })
  fileIds?: string[];
}

export class UpdateOlympiadDto extends PartialType(CreateOlympiadDto) {}

export class FilterOlympiadDto {
  @IsOptional()
  @IsEnum(OlympiadStatus)
  status?: OlympiadStatus;
}

export class CancelOlympiadDto {
  @IsDefined()
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reason: string;
}
