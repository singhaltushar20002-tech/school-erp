import {
  ArrayMaxSize,
  ArrayMinSize,
  IsEnum,
  IsArray,
  IsDefined,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { IsDateOnly } from '~/common/decorators/is-date-only.decorator';
import { MaterialKind } from '../entities/study-material.entity';

export class CreateHomeworkDto {
  @IsDefined()
  @IsUUID('4')
  sectionId: string;

  @IsDefined()
  @IsUUID('4')
  classSubjectId: string;

  @IsDefined()
  @IsString()
  @MaxLength(200)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string | null;

  @IsDefined()
  @IsDateOnly()
  dueDate: string;

  /** From `POST /homework/attachments`. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUUID('4', { each: true })
  attachmentFileIds?: string[];
}

export class FilterHomeworkDto {
  @IsOptional()
  @IsUUID('4')
  sectionId?: string;

  /** Due on or after (default: 14 days ago). */
  @IsOptional()
  @IsDateOnly()
  from?: string;
}

/** Everyone who handed it in; the rest have not. */
export class SetSubmissionsDto {
  @IsDefined()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('4', { each: true })
  enrollmentIds: string[];
}

/** A student's work handed in online: files and/or a note. */
export class HandInDto {
  /** From `POST /portal/children/:id/homework/files`. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUUID('4', { each: true })
  fileIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

/** The teacher's comments on handed-in work. */
export class ReviewSubmissionDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  feedback?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  grade?: string;
}

/** Shares study material with one or more sections of a class. */
export class CreateStudyMaterialDto {
  @IsDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  sectionIds: string[];

  @IsDefined()
  @IsUUID('4')
  classSubjectId: string;

  @IsDefined()
  @IsEnum(MaterialKind)
  kind: MaterialKind;

  @IsDefined()
  @IsString()
  @MaxLength(200)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  /** From `POST /study-materials/files`. */
  @IsDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsUUID('4', { each: true })
  fileIds: string[];
}

export class FilterStudyMaterialDto {
  @IsOptional()
  @IsUUID('4')
  sectionId?: string;

  @IsOptional()
  @IsUUID('4')
  classSubjectId?: string;

  @IsOptional()
  @IsEnum(MaterialKind)
  kind?: MaterialKind;
}
