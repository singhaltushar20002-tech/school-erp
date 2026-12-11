import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { RequestContext } from '~/shared/request-context/request-context.service';
import {
  buildTemplate,
  parseSheet,
  type SheetColumn,
} from '~/shared/spreadsheet/spreadsheet';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { ClassSubjectService } from '~/modules/class-curriculum/services/class-subject.service';
import { DOMAIN_EVENTS } from '~/modules/domain-events/domain-events';
import { DomainEventService } from '~/modules/domain-events/domain-event.service';
import { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import {
  allows,
  type HomeworkScope,
} from '~/modules/homework/services/homework.service';
import { SectionService } from '~/modules/sections/section.service';
import { markAnswer } from '../domain/grading';
import { GradeAttemptDto, QuestionDto, SaveQuizDto } from '../dto/quiz.dto';
import {
  AnswerKey,
  AttemptStatus,
  Quiz,
  QuizAttempt,
  QuestionType,
  QuizStatus,
  ShowAnswers,
} from '../entities/quiz.entity';
import {
  QuizAttemptRepository,
  QuizQuestionRepository,
  QuizRepository,
} from '../repositories/quiz.repositories';

/** Who the teacher may reach: same as homework (their subjects and sections). */
export type QuizScope = HomeworkScope;

const reaches = (
  scope: QuizScope,
  q: Pick<Quiz, 'sectionIds' | 'classSubjectId'>,
  every = false,
) => {
  const test = (sectionId: string) =>
    allows(scope, { sectionId, classSubjectId: q.classSubjectId });
  return every ? q.sectionIds.every(test) : q.sectionIds.some(test);
};

interface ImportRow {
  type: string;
  question: string;
  a?: string;
  b?: string;
  c?: string;
  d?: string;
  e?: string;
  f?: string;
  correct?: string;
  marks?: number;
  explanation?: string;
}

const TYPE_NAMES: Record<string, QuestionType> = {
  'single choice': QuestionType.SINGLE,
  'multiple choice': QuestionType.MULTIPLE,
  'true/false': QuestionType.TRUE_FALSE,
  number: QuestionType.NUMBER,
  'short answer': QuestionType.SHORT,
};

const IMPORT_COLUMNS: SheetColumn<ImportRow>[] = [
  {
    key: 'type',
    header: 'Type',
    required: true,
    options: Object.keys(TYPE_NAMES),
    example: 'single choice',
    width: 18,
  },
  {
    key: 'question',
    header: 'Question',
    required: true,
    example: 'What is 1/2 + 1/4?',
    width: 40,
  },
  { key: 'a', header: 'Option A', example: '3/4' },
  { key: 'b', header: 'Option B', example: '2/6' },
  { key: 'c', header: 'Option C', example: '1/8' },
  { key: 'd', header: 'Option D', example: '1' },
  { key: 'e', header: 'Option E' },
  { key: 'f', header: 'Option F' },
  { key: 'correct', header: 'Correct', example: 'A', width: 22 },
  { key: 'marks', header: 'Marks', type: 'number', example: 1 },
  { key: 'explanation', header: 'Explanation', width: 30 },
];

/**
 * Quizzes and tests for teachers (Phase B): write a draft, import
 * questions from Excel, publish to sections, see results and mark short
 * answers. Same reach as homework.
 */
@Injectable()
export class QuizService {
  constructor(
    private readonly quizzes: QuizRepository,
    private readonly questions: QuizQuestionRepository,
    private readonly attempts: QuizAttemptRepository,
    private readonly sections: SectionService,
    private readonly classSubjects: ClassSubjectService,
    private readonly enrollments: EnrollmentService,
    private readonly events: DomainEventService,
    private readonly context: RequestContext,
    @Inject(TENANT_DATASOURCE) private readonly ds: TenantDataSourceProxy,
  ) {}

  private summary(q: Quiz, attempted?: number) {
    return {
      id: q.id,
      kind: q.kind,
      title: q.title,
      status: q.status,
      classSubjectId: q.classSubjectId,
      subjectName: q.classSubject?.subject?.name ?? '',
      className: q.classSubject?.schoolClass?.name ?? '',
      sectionIds: q.sectionIds,
      opensAt: q.opensAt,
      closesAt: q.closesAt,
      timeLimitMinutes: q.timeLimitMinutes,
      totalMarks: q.totalMarks,
      attempted: attempted ?? null,
    };
  }

  async list(scope: QuizScope) {
    const sectionIds =
      scope === null ? null : [...new Set(scope.map((a) => a.sectionId))];
    const rows = (await this.quizzes.findForSections(sectionIds)).filter((q) =>
      reaches(scope, q),
    );
    const attempts = await this.attempts.forQuizzes(rows.map((q) => q.id));
    return rows.map((q) =>
      this.summary(
        q,
        attempts.filter(
          (a) => a.quizId === q.id && a.status !== AttemptStatus.IN_PROGRESS,
        ).length,
      ),
    );
  }

  /** The quiz with its questions and answer key (teachers only). */
  async get(id: string, scope: QuizScope) {
    const q = await this.find(id, scope);
    return {
      ...this.summary(q),
      instructions: q.instructions,
      shuffleQuestions: q.shuffleQuestions,
      showAnswers: q.showAnswers,
      questions: (q.questions ?? []).map((x) => ({
        id: x.id,
        type: x.type,
        text: x.text,
        options: x.options,
        answerKey: x.answerKey,
        marks: x.marks,
        explanation: x.explanation,
      })),
    };
  }

  private async find(id: string, scope: QuizScope, every = false) {
    const q = await this.quizzes.findFull(id);
    if (!q || !reaches(scope, q, every)) {
      throw new NotFoundException(`Quiz "${id}" not found`);
    }
    return q;
  }

  create(dto: SaveQuizDto, scope: QuizScope) {
    return this.ds.runInTransaction(async () => {
      await this.checkTarget(dto, scope);
      const questions = this.checkQuestions(dto.questions);
      const quiz = await this.quizzes.saveNew({
        ...this.fields(dto),
        status: QuizStatus.DRAFT,
        totalMarks: questions.reduce((n, x) => n + x.marks, 0),
        publishedAt: null,
        createdBy: this.context.current().userId ?? null,
      });
      await this.questions.replaceFor(quiz.id, questions);
      return this.get(quiz.id, null);
    });
  }

  /** Drafts only: once published, students may already be taking it. */
  update(id: string, dto: SaveQuizDto, scope: QuizScope) {
    return this.ds.runInTransaction(async () => {
      const quiz = await this.find(id, scope, true);
      if (quiz.status !== QuizStatus.DRAFT) {
        throw new ConflictException({
          message: 'A published quiz can no longer be changed',
          code: 'QUIZ_PUBLISHED',
        });
      }
      await this.checkTarget(dto, scope);
      const questions = this.checkQuestions(dto.questions);
      await this.quizzes.patch(id, {
        ...this.fields(dto),
        totalMarks: questions.reduce((n, x) => n + x.marks, 0),
      });
      await this.questions.replaceFor(id, questions);
      return this.get(id, null);
    });
  }

  private fields(dto: SaveQuizDto) {
    return {
      classSubjectId: dto.classSubjectId,
      sectionIds: [...new Set(dto.sectionIds)],
      kind: dto.kind,
      title: dto.title.trim(),
      instructions: dto.instructions?.trim() || null,
      opensAt: new Date(dto.opensAt),
      closesAt: new Date(dto.closesAt),
      timeLimitMinutes: dto.timeLimitMinutes ?? null,
      shuffleQuestions: dto.shuffleQuestions ?? false,
      showAnswers: dto.showAnswers ?? ShowAnswers.AFTER_CLOSE,
    };
  }

  /** Students see it from `opensAt`; families are told. */
  publish(id: string, scope: QuizScope) {
    return this.ds.runInTransaction(async () => {
      const quiz = await this.find(id, scope, true);
      if (quiz.status !== QuizStatus.DRAFT) {
        throw new ConflictException({
          message: 'Already published',
          code: 'QUIZ_PUBLISHED',
        });
      }
      if (!quiz.questions?.length) {
        throw new BadRequestException({
          message: 'Add at least one question',
          code: 'QUIZ_NO_QUESTIONS',
        });
      }
      if (quiz.closesAt.getTime() <= Date.now()) {
        throw new BadRequestException({
          message: 'The closing time has already passed',
          code: 'QUIZ_CLOSES_PAST',
        });
      }
      await this.quizzes.patch(id, {
        status: QuizStatus.PUBLISHED,
        publishedAt: new Date(),
      });
      const studentIds = (
        await Promise.all(
          quiz.sectionIds.map((s) => this.enrollments.findActiveInSection(s)),
        )
      )
        .flat()
        .map((e) => e.studentId);
      await this.events.record(DOMAIN_EVENTS.QUIZ_PUBLISHED, {
        quizId: id,
        studentIds,
        title: quiz.title,
        subject: quiz.classSubject?.subject?.name ?? '',
        kind: quiz.kind,
        opensAt: quiz.opensAt.toISOString(),
        closesAt: quiz.closesAt.toISOString(),
      });
      return this.get(id, null);
    });
  }

  /** A draft, or a published one nobody has started. */
  async remove(id: string, scope: QuizScope) {
    const quiz = await this.find(id, scope, true);
    if ((await this.attempts.forQuizzes([id])).length) {
      throw new ConflictException({
        message: 'Students have already taken it',
        code: 'QUIZ_HAS_ATTEMPTS',
      });
    }
    await this.quizzes.remove(quiz);
  }

  /** Every student of its sections and how they did. */
  async results(id: string, scope: QuizScope) {
    const quiz = await this.find(id, scope);
    const attempts = new Map(
      (await this.attempts.forQuizzes([id])).map((a) => [a.enrollmentId, a]),
    );
    const roster: {
      enrollmentId: string;
      rollNo: string | null;
      name: string;
      sectionName: string;
      attemptId: string | null;
      status: AttemptStatus | null;
      score: number | null;
      waiting: number;
      submittedAt: Date | null;
    }[] = [];
    for (const sectionId of quiz.sectionIds) {
      if (!allows(scope, { sectionId, classSubjectId: quiz.classSubjectId })) {
        continue;
      }
      const section = await this.sections.findById(sectionId);
      for (const e of await this.enrollments.findActiveInSection(sectionId)) {
        const a = attempts.get(e.id);
        roster.push({
          enrollmentId: e.id,
          rollNo: e.rollNo,
          name: e.student?.fullName ?? '',
          sectionName: section.name,
          attemptId: a?.id ?? null,
          status: a?.status ?? null,
          score: a && a.status !== AttemptStatus.IN_PROGRESS ? a.score : null,
          waiting: a
            ? (quiz.questions ?? []).filter((x) => a.marks[x.id] === undefined)
                .length
            : 0,
          submittedAt: a?.submittedAt ?? null,
        });
      }
    }
    // By section, then roll number as a number (2 before 10).
    const roll = (r: string | null) => Number.parseInt(r ?? '', 10);
    roster.sort(
      (a, b) =>
        a.sectionName.localeCompare(b.sectionName) ||
        (Number.isNaN(roll(a.rollNo)) ? Infinity : roll(a.rollNo)) -
          (Number.isNaN(roll(b.rollNo)) ? Infinity : roll(b.rollNo)) ||
        a.name.localeCompare(b.name),
    );
    return { quiz: this.summary(quiz), roster };
  }

  /** One student's answers with the key, for marking. */
  async attempt(attemptId: string, scope: QuizScope) {
    const a = await this.attempts.findById(attemptId);
    if (!a) throw new NotFoundException(`Attempt "${attemptId}" not found`);
    const quiz = await this.find(a.quizId, scope);
    return {
      id: a.id,
      status: a.status,
      score: a.score,
      totalMarks: quiz.totalMarks,
      submittedAt: a.submittedAt,
      questions: (quiz.questions ?? []).map((x) => ({
        id: x.id,
        type: x.type,
        text: x.text,
        options: x.options,
        answerKey: x.answerKey,
        marks: x.marks,
        given: a.answers[x.id] ?? null,
        awarded: a.marks[x.id] ?? null,
      })),
    };
  }

  /** The teacher marks answers that wait for them (or corrects a mark). */
  grade(attemptId: string, dto: GradeAttemptDto, scope: QuizScope) {
    return this.ds.runInTransaction(async () => {
      const a = await this.attempts.lock(attemptId);
      if (!a) throw new NotFoundException(`Attempt "${attemptId}" not found`);
      const quiz = await this.find(a.quizId, scope);
      if (a.status === AttemptStatus.IN_PROGRESS) {
        throw new ConflictException({
          message: 'The student is still taking it',
          code: 'QUIZ_ATTEMPT_OPEN',
        });
      }
      const marks = { ...a.marks };
      for (const [qid, m] of Object.entries(dto.marks)) {
        const question = quiz.questions?.find((x) => x.id === qid);
        if (!question) continue;
        if (!Number.isInteger(m) || m < 0 || m > question.marks) {
          throw new BadRequestException({
            message: `Marks must be between 0 and ${question.marks}`,
            code: 'QUIZ_MARKS_OUT_OF_RANGE',
          });
        }
        marks[qid] = m;
      }
      const done = (quiz.questions ?? []).every(
        (x) => marks[x.id] !== undefined,
      );
      const wasGraded = a.status === AttemptStatus.GRADED;
      const score = Object.values(marks).reduce((n, m) => n + m, 0);
      await this.attempts.patch(a.id, {
        marks,
        score,
        status: done ? AttemptStatus.GRADED : AttemptStatus.SUBMITTED,
        gradedBy: this.context.current().userId ?? null,
        gradedAt: new Date(),
      });
      if (done && !wasGraded) {
        await this.events.record(DOMAIN_EVENTS.QUIZ_RESULT, {
          quizId: quiz.id,
          studentId: a.studentId,
          title: quiz.title,
          score,
          total: quiz.totalMarks,
        });
      }
      return this.attempt(a.id, scope);
    });
  }

  // --- Excel ------------------------------------------------------------------

  template(): Promise<Buffer> {
    return buildTemplate(IMPORT_COLUMNS, 'Questions');
  }

  /**
   * Questions from a filled-in template, for the builder to add (nothing
   * is saved). "Correct" is the letter(s) for choices ("A" or "A,C"),
   * true/false for true/false, the number (optionally "12 ± 0.5"), or the
   * accepted answers separated by "|" for short answers.
   */
  async importQuestions(file: Buffer) {
    const parsed = await parseSheet(file, IMPORT_COLUMNS);
    const questions: QuestionDto[] = [];
    const errors = [...parsed.errors];
    for (const { row, values } of parsed.rows) {
      const type =
        TYPE_NAMES[
          String(values.type ?? '')
            .trim()
            .toLowerCase()
        ];
      const fail = (message: string) =>
        errors.push({
          row,
          column: 'Correct',
          code: 'INVALID_QUESTION',
          message,
        });
      if (!type || !values.question) continue;
      const letters = ['a', 'b', 'c', 'd', 'e', 'f'] as const;
      const options = letters
        .map((l) => ({
          id: l.toUpperCase(),
          text: String(values[l] ?? '').trim(),
        }))
        .filter((o) => o.text);
      const correct = String(values.correct ?? '').trim();
      const key: AnswerKey = {};
      if (type === QuestionType.SINGLE || type === QuestionType.MULTIPLE) {
        key.optionIds = correct
          .toUpperCase()
          .split(/[\s,]+/)
          .filter(Boolean);
        if (
          !key.optionIds.length ||
          key.optionIds.some((id) => !options.find((o) => o.id === id))
        ) {
          fail('Give the letter of a filled-in option, like A or A,C');
          continue;
        }
      } else if (type === QuestionType.TRUE_FALSE) {
        const v = correct.toLowerCase();
        if (!['true', 'false'].includes(v)) {
          fail('Write true or false');
          continue;
        }
        key.truth = v === 'true';
      } else if (type === QuestionType.NUMBER) {
        const [v, tol] = correct
          .split(/±|\+-|\+\/-/)
          .map((s) => Number(s.trim()));
        if (!Number.isFinite(v)) {
          fail('Write the number, like 12 or 12 ± 0.5');
          continue;
        }
        key.value = v;
        key.tolerance = Number.isFinite(tol) ? tol : 0;
      } else {
        key.accepted = correct
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean);
      }
      questions.push({
        type,
        text: String(values.question).trim(),
        options:
          type === QuestionType.SINGLE || type === QuestionType.MULTIPLE
            ? options
            : [],
        answerKey: key,
        marks: Math.max(0, Math.round(Number(values.marks ?? 1))) || 1,
        explanation: values.explanation
          ? String(values.explanation)
          : undefined,
      });
    }
    return { questions, errors };
  }

  // --- Checks ----------------------------------------------------------------

  private async checkTarget(dto: SaveQuizDto, scope: QuizScope) {
    const subject = await this.classSubjects.findById(dto.classSubjectId);
    for (const sectionId of new Set(dto.sectionIds)) {
      const section = await this.sections.findById(sectionId);
      if (
        section.classId !== subject.classId ||
        section.academicYearId !== subject.academicYearId
      ) {
        throw new BadRequestException({
          message: "That subject isn't taught in every chosen section",
          code: 'QUIZ_SUBJECT_MISMATCH',
        });
      }
      if (!allows(scope, { sectionId, classSubjectId: dto.classSubjectId })) {
        throw new NotFoundException('Subject not found');
      }
    }
    if (new Date(dto.closesAt).getTime() <= new Date(dto.opensAt).getTime()) {
      throw new BadRequestException({
        message: 'It must close after it opens',
        code: 'QUIZ_WINDOW_INVALID',
      });
    }
  }

  /** Each question is complete for its type; returns rows to store. */
  private checkQuestions(list: QuestionDto[]) {
    return list.map((q, i) => {
      const bad = (message: string) =>
        new BadRequestException({
          message: `Question ${i + 1}: ${message}`,
          code: 'QUIZ_QUESTION_INVALID',
        });
      if (!q.text.trim()) throw bad('write the question');
      const options = q.options ?? [];
      const key: AnswerKey = {};
      switch (q.type) {
        case QuestionType.SINGLE:
        case QuestionType.MULTIPLE: {
          if (options.length < 2) throw bad('give at least two options');
          if (new Set(options.map((o) => o.id)).size !== options.length) {
            throw bad('options need different ids');
          }
          const ids = [...new Set(q.answerKey.optionIds ?? [])];
          if (
            !ids.length ||
            ids.some((id) => !options.find((o) => o.id === id))
          ) {
            throw bad('mark the right option');
          }
          if (q.type === QuestionType.SINGLE && ids.length !== 1) {
            throw bad('a single-choice question has one right option');
          }
          key.optionIds = ids;
          break;
        }
        case QuestionType.TRUE_FALSE:
          if (typeof q.answerKey.truth !== 'boolean')
            throw bad('choose true or false');
          key.truth = q.answerKey.truth;
          break;
        case QuestionType.NUMBER:
          if (typeof q.answerKey.value !== 'number')
            throw bad('give the right number');
          key.value = q.answerKey.value;
          key.tolerance = q.answerKey.tolerance ?? 0;
          break;
        case QuestionType.SHORT:
          key.accepted = (q.answerKey.accepted ?? [])
            .map((s) => s.trim())
            .filter(Boolean);
          break;
      }
      return {
        position: i + 1,
        type: q.type,
        text: q.text.trim(),
        options:
          q.type === QuestionType.SINGLE || q.type === QuestionType.MULTIPLE
            ? options.map((o) => ({ id: o.id, text: o.text.trim() }))
            : [],
        answerKey: key,
        marks: q.marks,
        explanation: q.explanation?.trim() || null,
      };
    });
  }

  /** Marks every answer that marks itself (used when an attempt ends). */
  static autoMarks(
    quiz: Quiz,
    attempt: Pick<QuizAttempt, 'answers' | 'marks'>,
  ) {
    const marks: Record<string, number> = { ...attempt.marks };
    for (const q of quiz.questions ?? []) {
      const m = markAnswer(q, attempt.answers[q.id]);
      if (m !== null) marks[q.id] = m;
    }
    return marks;
  }
}
