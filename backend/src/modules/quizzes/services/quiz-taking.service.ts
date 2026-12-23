import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { RequestContext } from '~/shared/request-context/request-context.service';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { DOMAIN_EVENTS } from '~/modules/domain-events/domain-events';
import { DomainEventService } from '~/modules/domain-events/domain-event.service';
import {
  AttemptStatus,
  GivenAnswer,
  Quiz,
  QuizAttempt,
  QuestionType,
  QuizStatus,
  ShowAnswers,
} from '../entities/quiz.entity';
import {
  QuizAttemptRepository,
  QuizRepository,
} from '../repositories/quiz.repositories';
import { QuizService } from './quiz.service';

/** Answers saved a little after time-up still count (slow networks). */
const GRACE_MS = 30_000;

/** Where a quiz stands for one student. */
export type QuizState =
  'upcoming' | 'open' | 'in_progress' | 'missed' | 'submitted' | 'graded';

/** Same order for the same attempt (Fisher–Yates on a seeded generator). */
function shuffled<T>(items: T[], seed: string): T[] {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Taking quizzes in the family portal (student or parent account): the
 * list for a child, starting (one attempt each), saving answers until
 * time-up, submitting, and the result. Time-up is enforced here, not only
 * by the page's timer: an attempt past its deadline is submitted as it is
 * the next time anyone looks at it.
 */
@Injectable()
export class QuizTakingService {
  constructor(
    private readonly quizzes: QuizRepository,
    private readonly attempts: QuizAttemptRepository,
    private readonly events: DomainEventService,
    private readonly context: RequestContext,
    @Inject(TENANT_DATASOURCE) private readonly ds: TenantDataSourceProxy,
  ) {}

  /** The child's published quizzes, newest first, with where each stands. */
  async list(enrollmentId: string, sectionId: string) {
    const quizzes = await this.quizzes.findForSections([sectionId], true);
    const attempts = new Map(
      (
        await this.attempts.forQuizzes(
          quizzes.map((q) => q.id),
          enrollmentId,
        )
      ).map((a) => [a.quizId, a]),
    );
    const out: ReturnType<typeof this.card>[] = [];
    for (const q of quizzes) {
      let a = attempts.get(q.id) ?? null;
      if (a) a = await this.finishIfOver(a, q.id);
      out.push(this.card(q, a));
    }
    return out;
  }

  private card(q: Quiz, a: QuizAttempt | null) {
    const now = Date.now();
    const state: QuizState = a
      ? a.status === AttemptStatus.IN_PROGRESS
        ? 'in_progress'
        : a.status
      : now < q.opensAt.getTime()
        ? 'upcoming'
        : now > q.closesAt.getTime()
          ? 'missed'
          : 'open';
    return {
      id: q.id,
      kind: q.kind,
      title: q.title,
      subjectName: q.classSubject?.subject?.name ?? '',
      opensAt: q.opensAt,
      closesAt: q.closesAt,
      timeLimitMinutes: q.timeLimitMinutes,
      totalMarks: q.totalMarks,
      state,
      attemptId: a?.id ?? null,
      score: a?.status === AttemptStatus.GRADED ? a.score : null,
    };
  }

  private async quizFor(quizId: string, sectionId: string): Promise<Quiz> {
    const q = await this.quizzes.findFull(quizId);
    if (
      !q ||
      q.status !== QuizStatus.PUBLISHED ||
      !q.sectionIds.includes(sectionId)
    ) {
      throw new NotFoundException(`Quiz "${quizId}" not found`);
    }
    return q;
  }

  /** Starts the child's one attempt, or returns the one in progress. */
  start(
    enrollmentId: string,
    studentId: string,
    sectionId: string,
    quizId: string,
  ) {
    return this.ds.runInTransaction(async () => {
      const quiz = await this.quizFor(quizId, sectionId);
      const existing = (
        await this.attempts.forQuizzes([quizId], enrollmentId)
      )[0];
      if (existing) {
        const a = await this.finishIfOver(existing, quizId);
        if (a.status !== AttemptStatus.IN_PROGRESS) {
          throw new ConflictException({
            message: 'Already taken',
            code: 'QUIZ_ALREADY_TAKEN',
          });
        }
        return this.paper(quiz, a);
      }
      const now = Date.now();
      if (now < quiz.opensAt.getTime()) {
        throw new ConflictException({
          message: "It hasn't opened yet",
          code: 'QUIZ_NOT_OPEN',
        });
      }
      if (now >= quiz.closesAt.getTime()) {
        throw new ConflictException({
          message: 'It has closed',
          code: 'QUIZ_CLOSED',
        });
      }
      const limit = quiz.timeLimitMinutes
        ? now + quiz.timeLimitMinutes * 60_000
        : Infinity;
      const ids = (quiz.questions ?? []).map((q) => q.id);
      const attempt = await this.attempts.saveNew({
        quizId,
        enrollmentId,
        studentId,
        startedBy: this.context.current().userId ?? null,
        startedAt: new Date(now),
        deadlineAt: new Date(Math.min(limit, quiz.closesAt.getTime())),
        submittedAt: null,
        questionOrder: quiz.shuffleQuestions
          ? shuffled(ids, `${enrollmentId}:${quizId}`)
          : ids,
        answers: {},
        marks: {},
        score: 0,
        status: AttemptStatus.IN_PROGRESS,
        gradedBy: null,
        gradedAt: null,
      });
      return this.paper(quiz, attempt);
    });
  }

  /** The questions as the student sees them: no answer key. */
  private paper(quiz: Quiz, a: QuizAttempt) {
    const byId = new Map((quiz.questions ?? []).map((q) => [q.id, q]));
    return {
      attemptId: a.id,
      quizId: quiz.id,
      title: quiz.title,
      instructions: quiz.instructions,
      totalMarks: quiz.totalMarks,
      deadlineAt: a.deadlineAt,
      serverNow: new Date(),
      answers: a.answers,
      questions: a.questionOrder
        .map((id) => byId.get(id))
        .filter((q) => !!q)
        .map((q) => ({
          id: q.id,
          type: q.type,
          text: q.text,
          options: q.options,
          marks: q.marks,
        })),
    };
  }

  private async own(attemptId: string, enrollmentId: string) {
    const a = await this.attempts.lock(attemptId);
    if (!a || a.enrollmentId !== enrollmentId) {
      throw new NotFoundException(`Attempt "${attemptId}" not found`);
    }
    return a;
  }

  /** Saves answers (merged); refused after time-up and once submitted. */
  saveAnswers(
    enrollmentId: string,
    attemptId: string,
    raw: Record<string, unknown>,
  ) {
    return this.ds.runInTransaction(async () => {
      const a = await this.own(attemptId, enrollmentId);
      if (a.status !== AttemptStatus.IN_PROGRESS) {
        throw new ConflictException({
          message: 'Already submitted',
          code: 'QUIZ_SUBMITTED',
        });
      }
      if (Date.now() > a.deadlineAt.getTime() + GRACE_MS) {
        await this.finish(a, a.quizId);
        throw new ConflictException({
          message: "Time's up: your answers were submitted",
          code: 'QUIZ_TIME_UP',
        });
      }
      const quiz = (await this.quizzes.findFull(a.quizId))!;
      const answers = this.merge(quiz, a.answers, raw);
      await this.attempts.patch(a.id, { answers });
      return { saved: Object.keys(answers).length };
    });
  }

  /** Keeps only answers of the right shape for their question. */
  /** Saved answers updated with `raw`; null or "" clears an answer. */
  private merge(
    quiz: Quiz,
    saved: Record<string, GivenAnswer>,
    raw: Record<string, unknown>,
  ) {
    const out = { ...saved, ...this.clean(quiz, raw) };
    for (const [id, v] of Object.entries(raw)) {
      if (v === null || v === '') delete out[id];
    }
    return out;
  }

  private clean(quiz: Quiz, raw: Record<string, unknown>) {
    const out: Record<string, GivenAnswer> = {};
    for (const q of quiz.questions ?? []) {
      if (!(q.id in raw)) continue;
      const v = raw[q.id];
      const ids = new Set(q.options.map((o) => o.id));
      switch (q.type) {
        case QuestionType.SINGLE:
        case QuestionType.MULTIPLE:
          if (Array.isArray(v)) {
            const picked = [
              ...new Set(
                v.filter(
                  (x): x is string => typeof x === 'string' && ids.has(x),
                ),
              ),
            ];
            out[q.id] =
              q.type === QuestionType.SINGLE ? picked.slice(0, 1) : picked;
          }
          break;
        case QuestionType.TRUE_FALSE:
          if (typeof v === 'boolean') out[q.id] = v;
          break;
        case QuestionType.NUMBER:
          if (typeof v === 'number' && Number.isFinite(v)) out[q.id] = v;
          break;
        case QuestionType.SHORT:
          if (typeof v === 'string') out[q.id] = v.slice(0, 2000);
          break;
      }
    }
    return out;
  }

  /** Hands it in now (answers can be sent along). */
  submit(
    enrollmentId: string,
    attemptId: string,
    raw?: Record<string, unknown>,
  ) {
    return this.ds.runInTransaction(async () => {
      const a = await this.own(attemptId, enrollmentId);
      if (a.status !== AttemptStatus.IN_PROGRESS) {
        throw new ConflictException({
          message: 'Already submitted',
          code: 'QUIZ_SUBMITTED',
        });
      }
      const quiz = (await this.quizzes.findFull(a.quizId))!;
      if (raw && Date.now() <= a.deadlineAt.getTime() + GRACE_MS) {
        a.answers = this.merge(quiz, a.answers, raw);
      }
      await this.finish(a, a.quizId, quiz);
      return this.result(enrollmentId, a.quizId, quiz);
    });
  }

  private async finishIfOver(a: QuizAttempt, quizId: string) {
    if (
      a.status === AttemptStatus.IN_PROGRESS &&
      Date.now() > a.deadlineAt.getTime() + GRACE_MS
    ) {
      return this.finish(a, quizId);
    }
    return a;
  }

  /** Marks what marks itself; graded when nothing waits for the teacher. */
  private async finish(a: QuizAttempt, quizId: string, loaded?: Quiz) {
    const quiz = loaded ?? (await this.quizzes.findFull(quizId))!;
    const marks = QuizService.autoMarks(quiz, a);
    const graded = (quiz.questions ?? []).every(
      (q) => marks[q.id] !== undefined,
    );
    const patch: Partial<QuizAttempt> = {
      answers: a.answers,
      marks,
      score: Object.values(marks).reduce((n, m) => n + m, 0),
      status: graded ? AttemptStatus.GRADED : AttemptStatus.SUBMITTED,
      submittedAt: new Date(),
    };
    await this.attempts.patch(a.id, patch);
    Object.assign(a, patch);
    if (graded) {
      await this.events.record(DOMAIN_EVENTS.QUIZ_RESULT, {
        quizId,
        studentId: a.studentId,
        title: quiz.title,
        score: a.score,
        total: quiz.totalMarks,
      });
    }
    return a;
  }

  /**
   * The child's result: the score once marked, their answers, and the
   * right answers when the teacher's setting allows it.
   */
  async result(enrollmentId: string, quizId: string, loaded?: Quiz) {
    const quiz = loaded ?? (await this.quizzes.findFull(quizId))!;
    let a = (await this.attempts.forQuizzes([quizId], enrollmentId))[0];
    if (!a) throw new NotFoundException(`Quiz "${quizId}" not taken`);
    a = await this.finishIfOver(a, quizId);
    if (a.status === AttemptStatus.IN_PROGRESS) {
      throw new BadRequestException({
        message: 'Still being taken',
        code: 'QUIZ_ATTEMPT_OPEN',
      });
    }
    const reveal =
      quiz.showAnswers === ShowAnswers.AFTER_SUBMIT ||
      (quiz.showAnswers === ShowAnswers.AFTER_CLOSE &&
        Date.now() > quiz.closesAt.getTime());
    const graded = a.status === AttemptStatus.GRADED;
    return {
      quizId,
      title: quiz.title,
      status: a.status,
      score: graded ? a.score : null,
      totalMarks: quiz.totalMarks,
      submittedAt: a.submittedAt,
      answersShown: reveal,
      questions: a.questionOrder
        .map((id) => quiz.questions?.find((q) => q.id === id))
        .filter((q) => !!q)
        .map((q) => ({
          id: q.id,
          type: q.type,
          text: q.text,
          options: q.options,
          marks: q.marks,
          given: a.answers[q.id] ?? null,
          awarded:
            graded || a.marks[q.id] !== undefined
              ? (a.marks[q.id] ?? null)
              : null,
          answerKey: reveal ? q.answerKey : null,
          explanation: reveal ? q.explanation : null,
        })),
    };
  }

  /** For the portal page: resume an attempt in progress. */
  async paperFor(enrollmentId: string, sectionId: string, quizId: string) {
    const quiz = await this.quizFor(quizId, sectionId);
    const a = (await this.attempts.forQuizzes([quizId], enrollmentId))[0];
    if (!a) throw new NotFoundException(`Quiz "${quizId}" not started`);
    const now = await this.finishIfOver(a, quizId);
    if (now.status !== AttemptStatus.IN_PROGRESS) {
      throw new ConflictException({
        message: 'Already submitted',
        code: 'QUIZ_SUBMITTED',
      });
    }
    return this.paper(quiz, now);
  }
}
