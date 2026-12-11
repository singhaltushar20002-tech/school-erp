import { Injectable, Logger } from '@nestjs/common';
import { DOMAIN_EVENTS } from '~/modules/domain-events/domain-events';
import type { DomainEvent } from '~/modules/domain-events/entities/domain-event.entity';
import { DomainEventService } from '~/modules/domain-events/domain-event.service';
import { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import { GuardianService } from '~/modules/guardians/services/guardian.service';
import { NotificationService } from '~/modules/notifications/services/notification.service';
import { SettingsService } from '~/modules/settings/services/settings.service';
import { StudentService } from '~/modules/students/services/student.service';
import { formatMoney } from '~/shared/locale/format';

/** The events this dispatcher turns into notifications. */
export const DISPATCHED_EVENTS = [
  DOMAIN_EVENTS.RESULTS_PUBLISHED,
  DOMAIN_EVENTS.PAYMENT_RECEIVED,
  DOMAIN_EVENTS.FEES_DUE_REMINDER,
  DOMAIN_EVENTS.COLLECTION_OPENED,
  DOMAIN_EVENTS.WALLET_TOPUP,
  DOMAIN_EVENTS.WALLET_PURCHASE,
  DOMAIN_EVENTS.WALLET_LOW,
  DOMAIN_EVENTS.HOMEWORK_SET,
  DOMAIN_EVENTS.MATERIAL_POSTED,
  DOMAIN_EVENTS.HOMEWORK_CHECKED,
  DOMAIN_EVENTS.QUIZ_PUBLISHED,
  DOMAIN_EVENTS.QUIZ_RESULT,
  DOMAIN_EVENTS.DIARY_POSTED,
  DOMAIN_EVENTS.DIARY_REPLY,
  DOMAIN_EVENTS.OLYMPIAD_PUBLISHED,
  DOMAIN_EVENTS.OLYMPIAD_CANCELLED,
] as const;

/**
 * Reads the domain event outbox and notifies families (PRD 6.13
 * automated notices, Phase 1a channels): results published, payment
 * received, fees due. Each event is processed once and marked; one that
 * fails stays pending for the next run. `attendance.submitted` waits for
 * the Phase 1b absentee alerts.
 */
@Injectable()
export class EventDispatcherService {
  private readonly logger = new Logger(EventDispatcherService.name);

  constructor(
    private readonly events: DomainEventService,
    private readonly notifications: NotificationService,
    private readonly guardians: GuardianService,
    private readonly students: StudentService,
    private readonly enrollments: EnrollmentService,
    private readonly settings: SettingsService,
  ) {}

  async process(limit = 200): Promise<number> {
    let done = 0;
    for (const event of await this.events.pending(
      [...DISPATCHED_EVENTS],
      limit,
    )) {
      try {
        await this.handle(event);
        await this.events.markProcessed(event.id);
        done++;
      } catch (err) {
        this.logger.error(
          `Event ${event.type} ${event.id} failed: ${String(err)}`,
        );
      }
    }
    return done;
  }

  private async handle(event: DomainEvent): Promise<void> {
    const p = event.payload;
    const text = (key: string) => (typeof p[key] === 'string' ? p[key] : '');
    switch (event.type) {
      case DOMAIN_EVENTS.RESULTS_PUBLISHED: {
        const enrollments = await this.enrollments.findByIds(
          p.enrollmentIds as string[],
        );
        await this.perStudent(
          enrollments.map((e) => e.studentId),
          'resultPublished',
          (s) => ({
            student_name: s.fullName,
            result_name: text('resultName'),
          }),
          (studentId) => `/student/results?child=${studentId}`,
        );
        return;
      }
      case DOMAIN_EVENTS.PAYMENT_RECEIVED: {
        const { currency, numerals } = await this.settings.getSection('locale');
        const studentIds = p.studentIds as string[];
        const names = (await this.students.findManyByIds(studentIds)).map(
          (s) => s.fullName,
        );
        const family = await this.guardians.familyUserIds(studentIds);
        await this.notifications.notify({
          userIds: [...new Set([...family.values()].flat())],
          key: 'paymentReceived',
          vars: {
            amount: formatMoney(Number(p.amount), { currency, numerals }),
            receipt_number: text('receiptNumber'),
            student_name: names.join(', '),
          },
          link: '/student/fees',
          data: { receiptId: p.receiptId },
        });
        return;
      }
      case DOMAIN_EVENTS.COLLECTION_OPENED: {
        const { currency, numerals } = await this.settings.getSection('locale');
        await this.perStudent(
          p.studentIds as string[],
          'collectionOpened',
          (s) => ({
            student_name: s.fullName,
            title: text('title'),
            amount: formatMoney(Number(p.amount), { currency, numerals }),
            due_date: text('dueDate'),
          }),
          (studentId) => `/student/fees?child=${studentId}`,
        );
        return;
      }
      case DOMAIN_EVENTS.WALLET_TOPUP:
      case DOMAIN_EVENTS.WALLET_PURCHASE:
      case DOMAIN_EVENTS.WALLET_LOW: {
        const { currency, numerals } = await this.settings.getSection('locale');
        const money = (n: unknown) =>
          formatMoney(Number(n), { currency, numerals });
        const key =
          event.type === DOMAIN_EVENTS.WALLET_TOPUP
            ? 'walletTopup'
            : event.type === DOMAIN_EVENTS.WALLET_PURCHASE
              ? 'canteenPurchase'
              : 'walletLow';
        await this.perStudent(
          [p.studentId as string],
          key,
          (s) => ({
            student_name: s.fullName,
            amount: money(p.amount ?? 0),
            balance: money(p.balance),
            items: text('items'),
          }),
          (studentId) => `/student/canteen?child=${studentId}`,
        );
        return;
      }
      case DOMAIN_EVENTS.HOMEWORK_SET:
      case DOMAIN_EVENTS.MATERIAL_POSTED: {
        const homework = event.type === DOMAIN_EVENTS.HOMEWORK_SET;
        await this.perStudent(
          p.studentIds as string[],
          homework ? 'homeworkSet' : 'materialPosted',
          (s) => ({
            student_name: s.fullName,
            subject: text('subject'),
            title: text('title'),
            due_date: text('dueDate'),
          }),
          (studentId) => `/student/homework?child=${studentId}`,
        );
        return;
      }
      case DOMAIN_EVENTS.HOMEWORK_CHECKED: {
        await this.perStudent(
          [p.studentId as string],
          'homeworkChecked',
          (s) => ({
            student_name: s.fullName,
            title: text('title'),
            grade: text('grade') ? ` (${text('grade')})` : '',
          }),
          (studentId) => `/student/homework?child=${studentId}`,
        );
        return;
      }
      case DOMAIN_EVENTS.QUIZ_PUBLISHED: {
        const { timeZone, language } = await this.settings.getSection('locale');
        const when = (iso: string) =>
          new Intl.DateTimeFormat(language === 'hi' ? 'hi-IN' : 'en-IN', {
            timeZone,
            day: 'numeric',
            month: 'short',
            hour: 'numeric',
            minute: '2-digit',
          }).format(new Date(iso));
        const kind =
          text('kind') === 'test'
            ? language === 'hi'
              ? 'परीक्षा'
              : 'test'
            : language === 'hi'
              ? 'क्विज़'
              : 'quiz';
        await this.perStudent(
          p.studentIds as string[],
          'quizPublished',
          (s) => ({
            student_name: s.fullName,
            subject: text('subject'),
            kind,
            title: text('title'),
            opens: when(text('opensAt')),
            closes: when(text('closesAt')),
          }),
          (studentId) => `/student/homework?child=${studentId}`,
        );
        return;
      }
      case DOMAIN_EVENTS.QUIZ_RESULT: {
        await this.perStudent(
          [p.studentId as string],
          'quizResult',
          (s) => ({
            student_name: s.fullName,
            title: text('title'),
            score: String(Number(p.score ?? 0)),
            total: String(Number(p.total ?? 0)),
          }),
          (studentId) => `/student/homework?child=${studentId}`,
        );
        return;
      }
      case DOMAIN_EVENTS.DIARY_POSTED: {
        await this.perStudent(
          p.studentIds as string[],
          'diaryPosted',
          (s) => ({
            student_name: s.fullName,
            title: text('title'),
            author: text('author'),
          }),
          (studentId) => `/student/diary?child=${studentId}`,
        );
        return;
      }
      case DOMAIN_EVENTS.OLYMPIAD_PUBLISHED: {
        const { currency, numerals } = await this.settings.getSection('locale');
        await this.perStudent(
          p.studentIds as string[],
          'olympiadPublished',
          (s) => ({
            student_name: s.fullName,
            title: text('title'),
            organiser: text('organiser'),
            exam_date: text('examDate'),
            deadline: text('deadline'),
            fee: formatMoney(Number(p.fee), { currency, numerals }),
          }),
          (studentId) => `/student/olympiads?child=${studentId}`,
        );
        return;
      }
      case DOMAIN_EVENTS.OLYMPIAD_CANCELLED: {
        await this.perStudent(
          p.studentIds as string[],
          'olympiadCancelled',
          (s) => ({
            student_name: s.fullName,
            title: text('title'),
            reason: text('reason'),
          }),
          (studentId) => `/student/olympiads?child=${studentId}`,
        );
        return;
      }
      case DOMAIN_EVENTS.DIARY_REPLY: {
        const [student] = await this.students.findManyByIds([
          p.studentId as string,
        ]);
        await this.notifications.notify({
          userIds: [p.teacherId as string],
          key: 'diaryReply',
          vars: {
            parent: text('parent'),
            student_name: student?.fullName ?? '',
            title: text('title'),
          },
          link: `/dashboard/diary/${text('entryId')}`,
          data: { entryId: text('entryId') },
        });
        return;
      }
      case DOMAIN_EVENTS.FEES_DUE_REMINDER: {
        const { currency, numerals } = await this.settings.getSection('locale');
        await this.perStudent(
          [p.studentId as string],
          'feeDue',
          (s) => ({
            student_name: s.fullName,
            invoice_number: text('invoiceNumber'),
            amount: formatMoney(Number(p.outstanding), { currency, numerals }),
            due_date: text('dueDate'),
          }),
          (studentId) => `/student/fees?child=${studentId}&pay=1`,
        );
        return;
      }
    }
  }

  /** One notification per student to the student's family. */
  private async perStudent(
    studentIds: string[],
    key:
      | 'resultPublished'
      | 'feeDue'
      | 'collectionOpened'
      | 'walletTopup'
      | 'canteenPurchase'
      | 'walletLow'
      | 'homeworkSet'
      | 'materialPosted'
      | 'homeworkChecked'
      | 'quizPublished'
      | 'quizResult'
      | 'diaryPosted'
      | 'olympiadPublished'
      | 'olympiadCancelled',
    vars: (s: { fullName: string }) => Record<string, string>,
    link: (studentId: string) => string,
  ): Promise<void> {
    const family = await this.guardians.familyUserIds(studentIds);
    for (const s of await this.students.findManyByIds(studentIds)) {
      const userIds = family.get(s.id) ?? [];
      if (!userIds.length) continue;
      await this.notifications.notify({
        userIds,
        key,
        vars: vars(s),
        link: link(s.id),
        data: { studentId: s.id },
      });
    }
  }
}
