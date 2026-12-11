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
import { OrgScopedEntity } from '~/tenancy/org-scoped.entity';
import { ClassSubject } from '~/modules/class-curriculum/entities/class-subject.entity';
import { Section } from '~/modules/sections/entities/section.entity';

export enum MaterialKind {
  WORKSHEET = 'worksheet',
  ASSIGNMENT = 'assignment',
  TEST_PAPER = 'test_paper',
  NOTES = 'notes',
  SYLLABUS = 'syllabus',
  OTHER = 'other',
}

/**
 * Study material a teacher shares with a section for a subject: worksheets,
 * assignments, test papers, notes (PDF, Word, Excel, PowerPoint, pictures).
 * Families see it in the portal. Shared with several sections at once, it
 * is one row per section.
 */
@Entity('study_materials')
@Index('idx_study_materials_section', ['orgId', 'sectionId', 'createdAt'])
export class StudyMaterial extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'section_id', type: 'uuid' })
  sectionId: string;

  @ManyToOne(() => Section, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'section_id' })
  section?: Section;

  @Column({ name: 'class_subject_id', type: 'uuid' })
  classSubjectId: string;

  @ManyToOne(() => ClassSubject, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'class_subject_id' })
  classSubject?: ClassSubject;

  @Column({ type: 'varchar', length: 16 })
  kind: MaterialKind;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({
    name: 'file_ids',
    type: 'uuid',
    array: true,
    default: () => "'{}'",
  })
  fileIds: string[];

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
