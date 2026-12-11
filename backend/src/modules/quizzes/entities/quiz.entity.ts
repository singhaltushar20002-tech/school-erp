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
import { ClassSubject } from '~/modules/class-curriculum/entities/class-subject.entity';

export enum QuizKind {
  QUIZ = 'quiz',
  TEST = 'test',
}

export enum QuizStatus {
  /** Being written; students don't see it. */
  DRAFT = 'draft',
  /** Students see it and can take it between opens_at and closes_at. */
  PUBLISHED = 'published',
}

/** When students see the right answers. */
export enum ShowAnswers {
  AFTER_SUBMIT = 'after_submit',
  AFTER_CLOSE = 'after_close',
  NEVER = 'never',
}

export enum QuestionType {
  SINGLE = 'single',
  MULTIPLE = 'multiple',
  TRUE_FALSE = 'true_false',
  NUMBER = 'number',
  SHORT = 'short',
}

export interface QuestionOption {
  id: string;
  text: string;
}

/** The right answer; never sent to students before they may see it. */
export interface AnswerKey {
  /** single / multiple: the correct option ids. */
  optionIds?: string[];
  /** true_false. */
  truth?: boolean;
  /** number, with how far off still counts. */
  value?: number;
  tolerance?: number;
  /** short: accepted answers (case and spacing ignored); none = marked by hand. */
  accepted?: string[];
}

/** A student's answer to one question. */
export type GivenAnswer = string[] | boolean | number | string;

/**
 * An online quiz or test for one class subject, given to one or more of
 * its sections (Phase B of the learning features). Choice, true/false and
 * number questions mark themselves; short answers are marked by the
 * teacher unless accepted answers are given.
 */
@Entity('quizzes')
@Index('idx_quizzes_subject', ['orgId', 'classSubjectId', 'createdAt'])
export class Quiz extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'class_subject_id', type: 'uuid' })
  classSubjectId: string;

  @ManyToOne(() => ClassSubject, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'class_subject_id' })
  classSubject?: ClassSubject;

  /** The sections that take it (all of the subject's class). */
  @Column({ name: 'section_ids', type: 'uuid', array: true })
  sectionIds: string[];

  @Column({ type: 'varchar', length: 8, default: QuizKind.QUIZ })
  kind: QuizKind;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true })
  instructions: string | null;

  @Column({ name: 'opens_at', type: 'timestamptz' })
  opensAt: Date;

  @Column({ name: 'closes_at', type: 'timestamptz' })
  closesAt: Date;

  /** Minutes from starting; null = until it closes. */
  @Column({ name: 'time_limit_minutes', type: 'int', nullable: true })
  timeLimitMinutes: number | null;

  @Column({ name: 'shuffle_questions', type: 'boolean', default: false })
  shuffleQuestions: boolean;

  @Column({
    name: 'show_answers',
    type: 'varchar',
    length: 16,
    default: ShowAnswers.AFTER_CLOSE,
  })
  showAnswers: ShowAnswers;

  @Column({ type: 'varchar', length: 16, default: QuizStatus.DRAFT })
  status: QuizStatus;

  @Column({ name: 'total_marks', type: 'int', default: 0 })
  totalMarks: number;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  publishedAt: Date | null;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy: string | null;

  @OneToMany(() => QuizQuestion, (q) => q.quiz)
  questions?: QuizQuestion[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity('quiz_questions')
@Index('idx_quiz_questions_quiz', ['orgId', 'quizId', 'position'])
export class QuizQuestion extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'quiz_id', type: 'uuid' })
  quizId: string;

  @ManyToOne(() => Quiz, (q) => q.questions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'quiz_id' })
  quiz?: Quiz;

  @Column({ type: 'int' })
  position: number;

  @Column({ type: 'varchar', length: 16 })
  type: QuestionType;

  @Column({ type: 'text' })
  text: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  options: QuestionOption[];

  @Column({ name: 'answer_key', type: 'jsonb' })
  answerKey: AnswerKey;

  @Column({ type: 'int', default: 1 })
  marks: number;

  /** Shown with the right answer. */
  @Column({ type: 'text', nullable: true })
  explanation: string | null;
}

export enum AttemptStatus {
  IN_PROGRESS = 'in_progress',
  /** Submitted; some answers wait for the teacher. */
  SUBMITTED = 'submitted',
  /** Every answer has marks. */
  GRADED = 'graded',
}

/** One student's go at a quiz (one per student). */
@Entity('quiz_attempts')
@Index('uq_quiz_attempts', ['orgId', 'quizId', 'enrollmentId'], {
  unique: true,
})
export class QuizAttempt extends OrgScopedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'quiz_id', type: 'uuid' })
  quizId: string;

  @ManyToOne(() => Quiz, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'quiz_id' })
  quiz?: Quiz;

  @Column({ name: 'enrollment_id', type: 'uuid' })
  enrollmentId: string;

  @Column({ name: 'student_id', type: 'uuid' })
  studentId: string;

  /** The portal user (student or parent) who started it. */
  @Column({ name: 'started_by', type: 'uuid', nullable: true })
  startedBy: string | null;

  @Column({ name: 'started_at', type: 'timestamptz' })
  startedAt: Date;

  /** Time-up: the time limit from starting, or when the quiz closes. */
  @Column({ name: 'deadline_at', type: 'timestamptz' })
  deadlineAt: Date;

  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true })
  submittedAt: Date | null;

  /** Question ids in the order this student sees them. */
  @Column({ name: 'question_order', type: 'uuid', array: true })
  questionOrder: string[];

  @Column({ type: 'jsonb', default: () => "'{}'" })
  answers: Record<string, GivenAnswer>;

  /** Marks per question; a question missing here waits for the teacher. */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  marks: Record<string, number>;

  @Column({ type: 'int', default: 0 })
  score: number;

  @Column({ type: 'varchar', length: 16, default: AttemptStatus.IN_PROGRESS })
  status: AttemptStatus;

  @Column({ name: 'graded_by', type: 'uuid', nullable: true })
  gradedBy: string | null;

  @Column({ name: 'graded_at', type: 'timestamptz', nullable: true })
  gradedAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
