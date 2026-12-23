import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDefined,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { IsDateOnly } from '~/common/decorators/is-date-only.decorator';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import { NOTIFICATION_EVENTS } from '~/modules/settings/settings.types';
import { LOCALES, type Locale } from '~/shared/locale/locales';

export class FilterNotificationDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  unreadOnly?: boolean;
}

export class SaveTemplateDto {
  @IsDefined()
  @IsIn(NOTIFICATION_EVENTS)
  key: string;

  @IsDefined()
  @IsIn(['inApp', 'email'])
  channel: 'inApp' | 'email';

  @IsDefined()
  @IsIn(LOCALES)
  locale: Locale;

  @IsDefined()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  subject: string;

  @IsDefined()
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  body: string;
}

export class FilterDeliveryLogDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['in_app', 'email', 'push'])
  channel?: string;

  @IsOptional()
  @IsIn(['queued', 'sent', 'failed'])
  status?: string;

  @IsOptional()
  @IsIn(NOTIFICATION_EVENTS)
  templateKey?: string;

  @IsOptional()
  @IsDateOnly()
  from?: string;

  @IsOptional()
  @IsDateOnly()
  to?: string;
}

/** A phone's Expo push token, from the mobile app. */
export class RegisterDeviceDto {
  @IsDefined()
  @IsString()
  @MaxLength(200)
  @Matches(/^Expo(nent)?PushToken\[[^\]]+\]$/, {
    message: 'token must be an Expo push token',
  })
  token: string;

  @IsDefined()
  @IsIn(['ios', 'android'])
  platform: 'ios' | 'android';
}

export class ForgetDeviceDto {
  @IsDefined()
  @IsString()
  @MaxLength(200)
  token: string;
}
