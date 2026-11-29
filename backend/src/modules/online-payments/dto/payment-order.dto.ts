import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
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

/** What checkout handed back (gateway specific; see the adapter). */
export class VerifyPaymentOrderDto {
  @IsDefined()
  @IsObject()
  payload: Record<string, unknown>;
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
