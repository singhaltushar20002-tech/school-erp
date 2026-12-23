import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { OrgScopedEntity } from '~/tenancy/org-scoped.entity';
import { Homework } from './homework.entity';

export enum SubmissionSource {
  /** The teacher ticked it as handed in (on paper, in class). */
  TEACHER = 'teacher',
  /** The student or a parent handed it in online, with files or a note. */
  ONLINE = 'online',
}

/**
 * A student handed the homework in (no row: not handed in): ticked by the
 * teacher, or handed in online with files. The teacher can add feedback
 * and a grade, which the family sees.
 */
@Entity('homework_submissions')
@Index('uq_homework_submissions', ['orgId', 'homeworkId', 'enrollmentId'], {
  unique: true,
})
export class HomeworkSubmission extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'homework_id', type: 'uuid' })
  homeworkId: string;

  @ManyToOne(() => Homework, (h) => h.submissions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'homework_id' })
  homework?: Homework;

  @Column({ name: 'enrollment_id', type: 'uuid' })
  enrollmentId: string;

  @Column({ name: 'marked_by', type: 'uuid', nullable: true })
  markedBy: string | null;

  /** When it was handed in (or ticked). */
  @Column({ name: 'marked_at', type: 'timestamptz' })
  markedAt: Date;

  @Column({ type: 'varchar', length: 16, default: SubmissionSource.TEACHER })
  source: SubmissionSource;

  /** Online hand-in: the work itself. */
  @Column({
    name: 'file_ids',
    type: 'uuid',
    array: true,
    default: () => "'{}'",
  })
  fileIds: string[];

  @Column({ type: 'text', nullable: true })
  note: string | null;

  /** Handed in after the due date. */
  @Column({ type: 'boolean', default: false })
  late: boolean;

  /** The teacher's comments back. */
  @Column({ type: 'text', nullable: true })
  feedback: string | null;

  /** Optional grade or marks, as the teacher writes it ("A", "8/10"). */
  @Column({ type: 'varchar', length: 20, nullable: true })
  grade: string | null;

  @Column({ name: 'checked_by', type: 'uuid', nullable: true })
  checkedBy: string | null;

  @Column({ name: 'checked_at', type: 'timestamptz', nullable: true })
  checkedAt: Date | null;
}
