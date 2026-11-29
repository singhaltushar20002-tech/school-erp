import { PartialType } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDefined,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsDateOnly } from '~/common/decorators/is-date-only.decorator';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import { MAX_MONEY } from '~/modules/fees/dto/fee-setup.dto';
import {
  CollectionMode,
  CollectionStatus,
} from '../entities/collection.entity';

export class CreateCollectionDto {
  @IsDefined()
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  /** Per student, minor units. */
  @IsDefined()
  @IsInt()
  @Min(1)
  @Max(MAX_MONEY)
  amount: number;

  @IsDefined()
  @IsDateOnly()
  dueDate: string;

  @IsDefined()
  @IsEnum(CollectionMode)
  mode: CollectionMode;

  /** Sections of the current session whose students are the audience. */
  @IsDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  sectionIds: string[];
}

/** Only while it is a draft. */
export class UpdateCollectionDto extends PartialType(CreateCollectionDto) {}

export class FilterCollectionDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(CollectionStatus)
  status?: CollectionStatus;
}

/** Bill more students (late admissions, or joining at the counter). */
export class AddCollectionMembersDto {
  @IsDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  studentIds: string[];
}

export class CancelCollectionDto {
  @IsDefined()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason: string;
}
