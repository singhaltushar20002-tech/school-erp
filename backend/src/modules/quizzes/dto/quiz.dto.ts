import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsDefined,
  IsEnum,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { QuestionType, QuizKind, ShowAnswers } from '../entities/quiz.entity';

export class QuestionOptionDto {
  /** Any short id the builder makes; answers refer to it. */
  @IsDefined()
  @IsString()
  @MaxLength(40)
  id: string;

  @IsDefined()
  @IsString()
  @MaxLength(500)
  text: string;
}

export class AnswerKeyDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  optionIds?: string[];

  @IsOptional()
  @IsBoolean()
  truth?: boolean;

  @IsOptional()
  @IsNumber()
  value?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  tolerance?: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  accepted?: string[];
}

export class QuestionDto {
  @IsDefined()
  @IsEnum(QuestionType)
  type: QuestionType;

  @IsDefined()
  @IsString()
  @MaxLength(2000)
  text: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionDto)
  options?: QuestionOptionDto[];

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => AnswerKeyDto)
  answerKey: AnswerKeyDto;

  @IsDefined()
  @IsInt()
  @Min(0)
  @Max(100)
  marks: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  explanation?: string;
}

/** The whole quiz, as the builder saves it (drafts only). */
export class SaveQuizDto {
  @IsDefined()
  @IsUUID('4')
  classSubjectId: string;

  @IsDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsUUID('4', { each: true })
  sectionIds: string[];

  @IsDefined()
  @IsEnum(QuizKind)
  kind: QuizKind;

  @IsDefined()
  @IsString()
  @MaxLength(200)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  instructions?: string;

  @IsDefined()
  @IsDateString()
  opensAt: string;

  @IsDefined()
  @IsDateString()
  closesAt: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(600)
  timeLimitMinutes?: number | null;

  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @IsOptional()
  @IsEnum(ShowAnswers)
  showAnswers?: ShowAnswers;

  @IsDefined()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => QuestionDto)
  questions: QuestionDto[];
}

/** Answers saved while taking it (merged over what was saved before). */
export class SaveAnswersDto {
  @IsDefined()
  @IsObject()
  answers: Record<string, unknown>;
}

/** The teacher's marks for answers that wait for them. */
export class GradeAttemptDto {
  @IsDefined()
  @IsObject()
  marks: Record<string, number>;
}
