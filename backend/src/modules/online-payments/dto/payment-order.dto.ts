import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  IsObject,
  IsOptional,
  IsUUID,
} from 'class-validator';
import { PaginationQueryDto } from '~/common/dto/pagination-query.dto';
import { PaymentOrderStatus } from '../entities/payment-order.entity';

/** Pay these invoices in full, for these of the user's children. */
export class CreatePaymentOrderDto {
  @IsDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsUUID('4', { each: true })
  studentIds: string[];

  @IsDefined()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  invoiceIds: string[];
}

/** Canteen credit, in minor units (₹1 to ₹1,00,000). */
export class CreateTopupOrderDto {
  @IsDefined()
  @IsUUID('4')
  studentId: string;

  @IsDefined()
  @IsInt()
  @Min(100)
  @Max(10_000_000)
  amount: number;
}

/** What checkout handed back (gateway specific; see the adapter). */
export class VerifyPaymentOrderDto {
  @IsDefined()
  @IsObject()
  payload: Record<string, unknown>;
}

/** Why an online payment is being sent back to the gateway. */
export class RefundPaymentOrderDto {
  @IsDefined()
  @IsString()
  @MaxLength(500)
  reason: string;
}

export class FilterPaymentOrderDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(PaymentOrderStatus)
  status?: PaymentOrderStatus;

  /** Paid orders with money that is no longer owed (to refund). */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  needsRefund?: boolean;
}
