import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { MoneyColumn } from '~/shared/database/numeric-column';
import { OrgScopedEntity } from '~/tenancy/org-scoped.entity';
import { Invoice } from '~/modules/fees/entities/invoice.entity';
import { Student } from '~/modules/students/entities/student.entity';

export enum CollectionMode {
  /** Everyone in the audience is billed when it opens (exam fee, ID card). */
  REQUIRED = 'required',
  /** Families choose to join (picnic, trip, club); joining bills them. */
  OPTIONAL = 'optional',
}

export enum CollectionStatus {
  DRAFT = 'draft',
  /** Billed / open to join. */
  OPEN = 'open',
  /** No more joining; the bills stay due. */
  CLOSED = 'closed',
  CANCELLED = 'cancelled',
}

export enum CollectionMemberStatus {
  /** Optional collection, the family hasn't answered. */
  PENDING = 'pending',
  /** Has an invoice (paid or not: see the invoice). */
  BILLED = 'billed',
  DECLINED = 'declined',
}

/**
 * Money for something beyond the regular fee (Phase 2 of
 * doc/online-payments.md): a trip, an event, an activity. Opening it bills
 * the chosen sections through ordinary ad hoc invoices, so counter
 * collection, online payment, receipts and reminders all work unchanged.
 */
@Entity('collections')
@Index('idx_collections_status', ['orgId', 'status'])
export class Collection extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  /** Per student, minor units. */
  @Column({ type: 'bigint', transformer: MoneyColumn })
  amount: number;

  @Column({ name: 'due_date', type: 'date' })
  dueDate: string;

  @Column({ type: 'varchar', length: 16 })
  mode: CollectionMode;

  @Column({ type: 'varchar', length: 16, default: CollectionStatus.DRAFT })
  status: CollectionStatus;

  /** The audience: these sections' active students when it opens. */
  @Column({ name: 'section_ids', type: 'uuid', array: true, default: '{}' })
  sectionIds: string[];

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  @Column({ name: 'opened_at', type: 'timestamptz', nullable: true })
  openedAt: Date | null;

  @Column({ name: 'closed_at', type: 'timestamptz', nullable: true })
  closedAt: Date | null;

  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  cancelledAt: Date | null;

  @OneToMany(() => CollectionMember, (m) => m.collection)
  members?: CollectionMember[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

/** One student of a collection's audience and where they stand. */
@Entity('collection_members')
@Index('uq_collection_members', ['orgId', 'collectionId', 'studentId'], {
  unique: true,
})
@Index('idx_collection_members_student', ['orgId', 'studentId'])
export class CollectionMember extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'collection_id', type: 'uuid' })
  collectionId: string;

  @ManyToOne(() => Collection, (c) => c.members, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'collection_id' })
  collection?: Collection;

  @Column({ name: 'student_id', type: 'uuid' })
  studentId: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student?: Student;

  /** The enrollment it was opened for (class and section on the roster). */
  @Column({ name: 'enrollment_id', type: 'uuid', nullable: true })
  enrollmentId: string | null;

  @Column({ type: 'varchar', length: 16 })
  status: CollectionMemberStatus;

  @Column({ name: 'invoice_id', type: 'uuid', nullable: true })
  invoiceId: string | null;

  @ManyToOne(() => Invoice, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'invoice_id' })
  invoice?: Invoice | null;

  /** Who joined or declined (a parent, or staff at the counter). */
  @Column({ name: 'responded_by', type: 'uuid', nullable: true })
  respondedBy: string | null;

  @Column({ name: 'responded_at', type: 'timestamptz', nullable: true })
  respondedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
