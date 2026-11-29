import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { MoneyColumn } from '~/shared/database/numeric-column';
import { OrgScopedEntity } from '~/tenancy/org-scoped.entity';
import { Student } from '~/modules/students/entities/student.entity';

export enum WalletStatus {
  ACTIVE = 'active',
  /** Parents or the school stopped spending (lost card, misuse). */
  FROZEN = 'frozen',
}

export enum WalletTransactionKind {
  /** Money in: a parent paid online, or the office took cash. */
  TOPUP = 'topup',
  /** Money out at the canteen counter. */
  PURCHASE = 'purchase',
  /** A purchase undone (wrong item, not served). */
  REVERSAL = 'reversal',
  /** Money given back to the family (leaving school, closing the wallet). */
  REFUND = 'refund',
}

/**
 * A student's canteen credit (Phase 3 of doc/online-payments.md). Families
 * top it up; the canteen charges it. The balance never goes below zero
 * and every change is a `wallet_transactions` row with the balance after.
 */
@Entity('wallets')
@Index('uq_wallets_student', ['orgId', 'studentId'], { unique: true })
export class Wallet extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'student_id', type: 'uuid' })
  studentId: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student?: Student;

  @Column({ type: 'bigint', transformer: MoneyColumn, default: 0 })
  balance: number;

  /** Most the child may spend in one school day; null = no limit. */
  @Column({
    name: 'daily_limit',
    type: 'bigint',
    transformer: MoneyColumn,
    nullable: true,
  })
  dailyLimit: number | null;

  @Column({ type: 'varchar', length: 16, default: WalletStatus.ACTIVE })
  status: WalletStatus;

  /** Set when the low-balance alert went out; cleared by the next top-up. */
  @Column({ name: 'low_alert_at', type: 'timestamptz', nullable: true })
  lowAlertAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

/** One change to a wallet. Never edited: a mistake is reversed. */
@Entity('wallet_transactions')
@Index('idx_wallet_transactions_wallet', ['orgId', 'walletId', 'createdAt'])
@Index('idx_wallet_transactions_day', ['orgId', 'kind', 'businessDate'])
export class WalletTransaction extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'wallet_id', type: 'uuid' })
  walletId: string;

  @ManyToOne(() => Wallet, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'wallet_id' })
  wallet?: Wallet;

  @Column({ name: 'student_id', type: 'uuid' })
  studentId: string;

  @Column({ type: 'varchar', length: 16 })
  kind: WalletTransactionKind;

  /** Signed: positive adds to the balance, negative takes from it. */
  @Column({ type: 'bigint', transformer: MoneyColumn })
  amount: number;

  @Column({ name: 'balance_after', type: 'bigint', transformer: MoneyColumn })
  balanceAfter: number;

  /** What was bought ("Samosa × 2, Juice"), or how it was paid. */
  @Column({ type: 'varchar', length: 300 })
  description: string;

  /** Top-ups and refunds: cash, upi, online. */
  @Column({ type: 'varchar', length: 16, nullable: true })
  channel: string | null;

  /** Gateway payment id, UPI reference, … */
  @Column({ type: 'varchar', length: 100, nullable: true })
  reference: string | null;

  /** The purchase a reversal undoes. */
  @Column({ name: 'reverses_id', type: 'uuid', nullable: true })
  reversesId: string | null;

  /** The school day (time zone of the school): daily limits, reports. */
  @Column({ name: 'business_date', type: 'date' })
  businessDate: string;

  /** Staff member at the counter or office; null for online top-ups. */
  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

/** The canteen's menu: quick buttons at the counter. */
@Entity('canteen_items')
@Index('uq_canteen_items_name', ['orgId', 'name'], { unique: true })
export class CanteenItem extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ type: 'bigint', transformer: MoneyColumn })
  price: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
