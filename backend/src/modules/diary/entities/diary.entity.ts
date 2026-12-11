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
import { OrgScopedEntity } from '~/tenancy/org-scoped.entity';
import { Section } from '~/modules/sections/entities/section.entity';

export enum DiaryCategory {
  NOTE = 'note',
  REMINDER = 'reminder',
  EVENT = 'event',
  BEHAVIOUR = 'behaviour',
  ACHIEVEMENT = 'achievement',
  HEALTH = 'health',
  OTHER = 'other',
}

/**
 * A note in the school diary (Phase C of the learning features): from a
 * teacher to the families of a whole section, or of some students in it.
 * Families are told, can sign it as seen and, when allowed, reply.
 */
@Entity('diary_entries')
@Index('idx_diary_entries_section', ['orgId', 'sectionId', 'entryDate'])
export class DiaryEntry extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'section_id', type: 'uuid' })
  sectionId: string;

  @ManyToOne(() => Section, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'section_id' })
  section?: Section;

  /** Only these students' families; empty = the whole section. */
  @Column({ name: 'student_ids', type: 'uuid', array: true, default: '{}' })
  studentIds: string[];

  @Column({ type: 'varchar', length: 16, default: DiaryCategory.NOTE })
  category: DiaryCategory;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text' })
  body: string;

  /** The day it's about (YYYY-MM-DD, school time). */
  @Column({ name: 'entry_date', type: 'date' })
  entryDate: string;

  @Column({ name: 'file_ids', type: 'uuid', array: true, default: '{}' })
  fileIds: string[];

  /** Families are asked to sign it as seen. */
  @Column({ name: 'needs_signature', type: 'boolean', default: true })
  needsSignature: boolean;

  @Column({ name: 'allow_reply', type: 'boolean', default: false })
  allowReply: boolean;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  /** The writer's name when it was written. */
  @Column({ name: 'author_name', type: 'varchar', length: 200, default: '' })
  authorName: string;

  @OneToMany(() => DiaryAck, (a) => a.entry)
  acks?: DiaryAck[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

/** One family's "seen" (and reply) for one student. */
@Entity('diary_acks')
@Index('uq_diary_acks', ['orgId', 'entryId', 'studentId'], { unique: true })
export class DiaryAck extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'entry_id', type: 'uuid' })
  entryId: string;

  @ManyToOne(() => DiaryEntry, (e) => e.acks, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'entry_id' })
  entry?: DiaryEntry;

  @Column({ name: 'student_id', type: 'uuid' })
  studentId: string;

  /** The parent (or student) who signed. */
  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'signer_name', type: 'varchar', length: 200, default: '' })
  signerName: string;

  @Column({ name: 'seen_at', type: 'timestamptz' })
  seenAt: Date;

  @Column({ type: 'text', nullable: true })
  reply: string | null;

  @Column({ name: 'replied_at', type: 'timestamptz', nullable: true })
  repliedAt: Date | null;
}
