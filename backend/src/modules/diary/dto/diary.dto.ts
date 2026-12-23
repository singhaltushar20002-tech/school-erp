import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { IsDateOnly } from '~/common/decorators/is-date-only.decorator';
import { DiaryCategory } from '../entities/diary.entity';

export class CreateDiaryEntryDto {
  @IsDefined()
  @IsUUID('4')
  sectionId: string;

  /** Only these students; leave empty for the whole section. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  studentIds?: string[];

  @IsDefined()
  @IsEnum(DiaryCategory)
  category: DiaryCategory;

  @IsDefined()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title: string;

  @IsDefined()
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  body: string;

  /** Defaults to today. */
  @IsOptional()
  @IsDateOnly()
  entryDate?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUUID('4', { each: true })
  fileIds?: string[];

  @IsOptional()
  @IsBoolean()
  needsSignature?: boolean;

  @IsOptional()
  @IsBoolean()
  allowReply?: boolean;
}

export class FilterDiaryDto {
  @IsOptional()
  @IsUUID('4')
  sectionId?: string;

  @IsOptional()
  @IsEnum(DiaryCategory)
  category?: DiaryCategory;
}

/** Signing as seen, with an optional reply. */
export class SignDiaryDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reply?: string;
}
