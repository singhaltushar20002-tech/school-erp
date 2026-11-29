import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { MoneyColumn } from '~/shared/database/numeric-column';
import { OrgScopedEntity } from '~/tenancy/org-scoped.entity';

export enum PaymentOrderStatus {
  /** Waiting for the parent to pay at the gateway. */
  CREATED = 'created',
  /** The gateway took the money; receipts are issued. */
  PAID = 'paid',
  /** The gateway refused the payment (or the parent gave up). */
  FAILED = 'failed',
}

/** What the money is for. Phase 2 adds collections, Phase 3 wallet top-ups. */
export enum PaymentOrderPurpose {
  FEES = 'fees',
  /** Canteen credit for one student (`studentId`). */
  WALLET_TOPUP = 'wallet_topup',
}

/** One invoice line the order pays, with the amount owed when it was made. */
export interface PaymentOrderLine {
  studentId: string;
  invoiceId: string;
  invoiceLineId: string;
  amount: number;
}

/**
 * An online payment attempt: what a parent chose to pay, the gateway's
 * order for it, and, once paid, the payments and receipts it became.
 * Settling is idempotent (the client callback and the webhook both land
 * here). When a line was settled at the counter in the meantime, the part
 * that could not be allocated is kept in `excess` for the school to
 * refund.
 */
@Entity('payment_orders')
@Index('idx_payment_orders_status', ['orgId', 'status', 'createdAt'])
@Index('uq_payment_orders_gateway_order', ['gateway', 'gatewayOrderId'], {
  unique: true,
  where: '"gateway_order_id" IS NOT NULL',
})
export class PaymentOrder extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 24, default: PaymentOrderPurpose.FEES })
  purpose: PaymentOrderPurpose;

  @Column({ type: 'varchar', length: 16, default: PaymentOrderStatus.CREATED })
  status: PaymentOrderStatus;

  @Column({ type: 'bigint', transformer: MoneyColumn })
  amount: number;

  @Column({ type: 'varchar', length: 3 })
  currency: string;

  /** `test`, `razorpay`. */
  @Column({ type: 'varchar', length: 24 })
  gateway: string;

  @Column({
    name: 'gateway_order_id',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  gatewayOrderId: string | null;

  @Column({
    name: 'gateway_payment_id',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  gatewayPaymentId: string | null;

  /** The portal user who started it. */
  @Column({ name: 'payer_user_id', type: 'uuid' })
  payerUserId: string;

  /** Fees: the invoice lines paid. Empty for a wallet top-up. */
  @Column({ type: 'jsonb' })
  lines: PaymentOrderLine[];

  /** Wallet top-up: whose wallet. */
  @Column({ name: 'student_id', type: 'uuid', nullable: true })
  studentId: string | null;

  /** Payments made from it, one per student. */
  @Column({ name: 'payment_ids', type: 'uuid', array: true, default: '{}' })
  paymentIds: string[];

  /** Paid but no longer owed (settled elsewhere first): to refund. */
  @Column({ type: 'bigint', transformer: MoneyColumn, default: 0 })
  excess: number;

  @Column({
    name: 'failure_reason',
    type: 'varchar',
    length: 300,
    nullable: true,
  })
  failureReason: string | null;

  @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
