import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import { WalletStatus } from '../entities/canteen.entity';

/** Most a wallet may hold or move at once: ₹1,00,000. */
export const MAX_WALLET = 10_000_000;

export class CanteenItemDto {
  @IsDefined()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @IsDefined()
  @IsInt()
  @Min(1)
  @Max(MAX_WALLET)
  price: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000)
  sortOrder?: number;
}

export class UpdateCanteenItemDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_WALLET)
  price?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10_000)
  sortOrder?: number;
}

/** A menu item (its price is read from the menu) or a custom line. */
export class SaleLineDto {
  @IsOptional()
  @IsUUID('4')
  itemId?: string;

  @ValidateIf((o: SaleLineDto) => !o.itemId)
  @IsDefined()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @ValidateIf((o: SaleLineDto) => !o.itemId)
  @IsDefined()
  @IsInt()
  @Min(1)
  @Max(MAX_WALLET)
  price?: number;

  @IsDefined()
  @IsInt()
  @Min(1)
  @Max(50)
  quantity: number;
}

export class SaleDto {
  @IsDefined()
  @IsUUID('4')
  studentId: string;

  @IsDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => SaleLineDto)
  lines: SaleLineDto[];
}

export class CashTopupDto {
  @IsDefined()
  @IsUUID('4')
  studentId: string;

  @IsDefined()
  @IsInt()
  @Min(100)
  @Max(MAX_WALLET)
  amount: number;

  @IsDefined()
  @IsIn(['cash', 'upi'])
  channel: 'cash' | 'upi';

  @IsOptional()
  @IsString()
  @MaxLength(100)
  reference?: string;
}

export class WalletRefundDto {
  @IsDefined()
  @IsUUID('4')
  studentId: string;

  @IsDefined()
  @IsInt()
  @Min(1)
  @Max(MAX_WALLET)
  amount: number;

  @IsDefined()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  reason: string;
}

/** Spending rules a parent (or the school) sets. */
export class WalletRulesDto {
  /** Per school day; null removes the limit. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(100)
  @Max(MAX_WALLET)
  dailyLimit?: number | null;

  @IsOptional()
  @IsEnum(WalletStatus)
  status?: WalletStatus;
}

export class FilterWalletDto extends PaginationQueryDto {
  /** Name or admission number. */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  q?: string;

  /** Only wallets at or below the school's low-balance mark. */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  low?: boolean;
}

export class PortalTopupDto {
  @IsDefined()
  @IsInt()
  @Min(100)
  @Max(MAX_WALLET)
  amount: number;
}
