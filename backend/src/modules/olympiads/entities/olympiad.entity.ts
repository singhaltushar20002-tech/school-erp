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

export enum OlympiadStatus {
  DRAFT = 'draft',
  /** Families of the sections see it and can register until the deadline. */
  OPEN = 'open',
  /** Registration stopped early; registrations and bills stay. */
  CLOSED = 'closed',
  CANCELLED = 'cancelled',
}

export enum OlympiadRegistrationStatus {
  REGISTERED = 'registered',
  WITHDRAWN = 'withdrawn',
}

/**
 * An olympiad or competitive exam the school takes part in (learning,
 * Phase D): who runs it, when, for which sections, the fee, and the
 * syllabus and sample papers. Families register their child in the
 * portal; a fee bills the child an ordinary invoice, paid online or at
 * the counter.
 */
@Entity('olympiads')
@Index('idx_olympiads_status', ['orgId', 'status'])
export class Olympiad extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  /** Who conducts it (e.g. "Science Olympiad Foundation"). */
  @Column({ type: 'varchar', length: 200 })
  organiser: string;

  @Column({ type: 'varchar', length: 120, default: '' })
  subject: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  website: string | null;

  @Column({ name: 'exam_date', type: 'date' })
  examDate: string;

  /** Last day families can register (inclusive, school time zone). */
  @Column({ name: 'registration_deadline', type: 'date' })
  registrationDeadline: string;

  /** Per student, minor units; 0 = free. */
  @Column({ type: 'bigint', transformer: MoneyColumn, default: 0 })
  fee: number;

  /** Who may register: these sections' students. */
  @Column({ name: 'section_ids', type: 'uuid', array: true, default: '{}' })
  sectionIds: string[];

  /** Syllabus, sample papers, circulars ('learning' files). */
  @Column({ name: 'file_ids', type: 'uuid', array: true, default: '{}' })
  fileIds: string[];

  @Column({ type: 'varchar', length: 16, default: OlympiadStatus.DRAFT })
  status: OlympiadStatus;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @OneToMany(() => OlympiadRegistration, (r) => r.olympiad)
  registrations?: OlympiadRegistration[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

/** One child registered (or once registered) for an olympiad. */
@Entity('olympiad_registrations')
@Index('uq_olympiad_registrations', ['orgId', 'olympiadId', 'studentId'], {
  unique: true,
})
@Index('idx_olympiad_registrations_student', ['orgId', 'studentId'])
export class OlympiadRegistration extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'olympiad_id', type: 'uuid' })
  olympiadId: string;

  @ManyToOne(() => Olympiad, (o) => o.registrations, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'olympiad_id' })
  olympiad?: Olympiad;

  @Column({ name: 'student_id', type: 'uuid' })
  studentId: string;

  @ManyToOne(() => Student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'student_id' })
  student?: Student;

  /** The section the child was in when registering. */
  @Column({ name: 'section_id', type: 'uuid' })
  sectionId: string;

  @Column({ type: 'varchar', length: 16 })
  status: OlympiadRegistrationStatus;

  /** The fee bill (none when free or withdrawn). */
  @Column({ name: 'invoice_id', type: 'uuid', nullable: true })
  invoiceId: string | null;

  @ManyToOne(() => Invoice, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'invoice_id' })
  invoice?: Invoice | null;

  @Column({ name: 'registered_by', type: 'uuid', nullable: true })
  registeredBy: string | null;

  @Column({ name: 'registered_at', type: 'timestamptz' })
  registeredAt: Date;

  @Column({ name: 'withdrawn_at', type: 'timestamptz', nullable: true })
  withdrawnAt: Date | null;

  /**
   * When the fee was fully paid, and the receipt that settled it: set in
   * the payment's own transaction (online or at the counter), cleared if
   * that money is reversed. Free registrations stay null.
   */
  @Column({ name: 'paid_at', type: 'timestamptz', nullable: true })
  paidAt: Date | null;

  @Column({ name: 'receipt_id', type: 'uuid', nullable: true })
  receiptId: string | null;

  @Column({
    name: 'receipt_number',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  receiptNumber: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
