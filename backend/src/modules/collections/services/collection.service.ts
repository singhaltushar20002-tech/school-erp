import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { In } from 'typeorm';
import { RequestContext } from '~/shared/request-context/request-context.service';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { AcademicYearService } from '~/modules/academic-years/academic-year.service';
import { AUDIT_ACTIONS } from '~/modules/audit/audit-actions';
import { AuditService } from '~/modules/audit/services/audit.service';
import { DOMAIN_EVENTS } from '~/modules/domain-events/domain-events';
import { DomainEventService } from '~/modules/domain-events/domain-event.service';
import { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import { invoiceOutstanding } from '~/modules/fees/services/invoice-totals.service';
import { InvoiceStatus } from '~/modules/fees/enums/fee.enum';
import { InvoiceService } from '~/modules/fees/services/invoice.service';
import { SectionService } from '~/modules/sections/section.service';
import {
  CollectionMemberRepository,
  CollectionRepository,
} from '../repositories/collection.repositories';
import {
  AddCollectionMembersDto,
  CreateCollectionDto,
  FilterCollectionDto,
  UpdateCollectionDto,
} from '../dto/collection.dto';
import {
  Collection,
  CollectionMember,
  CollectionMemberStatus,
  CollectionMode,
  CollectionStatus,
} from '../entities/collection.entity';

/** Where one student of a collection stands, for staff and parents. */
export interface CollectionMemberView {
  id: string;
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string | null;
  sectionName: string | null;
  status: CollectionMemberStatus;
  invoiceId: string | null;
  billed: number;
  outstanding: number;
  paid: boolean;
  respondedAt: Date | null;
}

const LIVE = [CollectionStatus.OPEN, CollectionStatus.CLOSED];

/**
 * Collections (Phase 2 of doc/online-payments.md): money for trips,
 * events and activities. A draft names the amount, the due date and the
 * sections; opening it snapshots the sections' active students as members
 * and, for a required collection, bills each of them with an ad hoc
 * invoice. Optional ones bill a student when the family (or staff) joins.
 * From then on it is ordinary fee money: counter or online payment,
 * receipts, reminders, the dues report.
 */
@Injectable()
export class CollectionService {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly members: CollectionMemberRepository,
    private readonly invoices: InvoiceService,
    private readonly enrollments: EnrollmentService,
    private readonly sections: SectionService,
    private readonly academicYears: AcademicYearService,
    private readonly events: DomainEventService,
    private readonly audit: AuditService,
    private readonly context: RequestContext,
    @Inject(TENANT_DATASOURCE) private readonly ds: TenantDataSourceProxy,
  ) {}

  // --- Staff ---------------------------------------------------------------

  async findAll(filter: FilterCollectionDto) {
    const page = await this.collections.findPage(
      { where: { status: filter.status }, order: { createdAt: 'DESC' } },
      filter,
    );
    const counts = await this.members.counts(page.items.map((c) => c.id));
    const paid = await this.paidCounts(page.items.map((c) => c.id));
    // Keep the Paginated instance: the envelope adds `meta` for it.
    return Object.assign(page, {
      items: page.items.map((c) => {
        const of = (s: CollectionMemberStatus) =>
          counts.find((r) => r.collectionId === c.id && r.status === s)?.n ?? 0;
        return {
          ...c,
          counts: {
            pending: of(CollectionMemberStatus.PENDING),
            billed: of(CollectionMemberStatus.BILLED),
            declined: of(CollectionMemberStatus.DECLINED),
            paid: paid.get(c.id) ?? 0,
          },
        };
      }),
    });
  }

  async findOne(id: string) {
    const collection = await this.get(id);
    const roster = await this.roster(id);
    const billed = roster.filter(
      (m) => m.status === CollectionMemberStatus.BILLED,
    );
    return {
      ...collection,
      totals: {
        members: roster.length,
        billed: billed.length,
        paid: billed.filter((m) => m.paid).length,
        pending: roster.filter(
          (m) => m.status === CollectionMemberStatus.PENDING,
        ).length,
        declined: roster.filter(
          (m) => m.status === CollectionMemberStatus.DECLINED,
        ).length,
        expected: billed.reduce((n, m) => n + m.billed, 0),
        collected: billed.reduce((n, m) => n + m.billed - m.outstanding, 0),
        outstanding: billed.reduce((n, m) => n + m.outstanding, 0),
      },
      members: roster,
    };
  }

  async create(dto: CreateCollectionDto): Promise<Collection> {
    await this.assertSections(dto.sectionIds);
    return this.collections.saveNew({
      title: dto.title.trim(),
      description: dto.description?.trim() || null,
      amount: dto.amount,
      dueDate: dto.dueDate,
      mode: dto.mode,
      status: CollectionStatus.DRAFT,
      sectionIds: [...new Set(dto.sectionIds)],
      createdBy: this.context.current().userId,
      openedAt: null,
      closedAt: null,
      cancelledAt: null,
    });
  }

  async update(id: string, dto: UpdateCollectionDto): Promise<Collection> {
    const collection = await this.get(id);
    this.assertStatus(collection, [CollectionStatus.DRAFT]);
    if (dto.sectionIds) await this.assertSections(dto.sectionIds);
    await this.collections.patch(id, {
      ...(dto.title !== undefined && { title: dto.title.trim() }),
      ...(dto.description !== undefined && {
        description: dto.description.trim() || null,
      }),
      ...(dto.amount !== undefined && { amount: dto.amount }),
      ...(dto.dueDate !== undefined && { dueDate: dto.dueDate }),
      ...(dto.mode !== undefined && { mode: dto.mode }),
      ...(dto.sectionIds && { sectionIds: [...new Set(dto.sectionIds)] }),
    });
    return this.get(id);
  }

  async remove(id: string): Promise<void> {
    const collection = await this.get(id);
    this.assertStatus(collection, [CollectionStatus.DRAFT]);
    await this.collections.deleteById(id);
  }

  /**
   * Opens a draft: its sections' active students become members; a
   * required collection bills each one now. Families are notified.
   */
  open(id: string) {
    return this.ds.runInTransaction(async () => {
      const collection = await this.lock(id);
      this.assertStatus(collection, [CollectionStatus.DRAFT]);
      const enrollments = (
        await Promise.all(
          collection.sectionIds.map((s) =>
            this.enrollments.findActiveInSection(s),
          ),
        )
      ).flat();
      const seen = new Set<string>();
      const audience = enrollments.filter(
        (e) => !seen.has(e.studentId) && !!seen.add(e.studentId),
      );
      if (!audience.length) {
        throw new ConflictException({
          message: 'These sections have no active students',
          code: 'COLLECTION_EMPTY',
        });
      }
      const required = collection.mode === CollectionMode.REQUIRED;
      for (const e of audience) {
        const member = await this.members.saveNew({
          collectionId: id,
          studentId: e.studentId,
          enrollmentId: e.id,
          status: CollectionMemberStatus.PENDING,
          invoiceId: null,
          respondedBy: null,
          respondedAt: null,
        });
        if (required) await this.bill(collection, member, false);
      }
      await this.collections.patch(id, {
        status: CollectionStatus.OPEN,
        openedAt: new Date(),
      });
      await this.audit.record({
        action: AUDIT_ACTIONS.COLLECTION_OPENED,
        entityType: 'collection',
        entityId: id,
        after: {
          title: collection.title,
          amount: collection.amount,
          mode: collection.mode,
          students: audience.length,
        },
      });
      await this.events.record(DOMAIN_EVENTS.COLLECTION_OPENED, {
        collectionId: id,
        title: collection.title,
        amount: collection.amount,
        dueDate: collection.dueDate,
        optional: !required,
        studentIds: audience.map((e) => e.studentId),
      });
      return this.findOne(id);
    });
  }

  /** No more joining; bills already made stay due. */
  close(id: string) {
    return this.ds.runInTransaction(async () => {
      const collection = await this.lock(id);
      this.assertStatus(collection, [CollectionStatus.OPEN]);
      await this.collections.patch(id, {
        status: CollectionStatus.CLOSED,
        closedAt: new Date(),
      });
      await this.audit.record({
        action: AUDIT_ACTIONS.COLLECTION_CLOSED,
        entityType: 'collection',
        entityId: id,
      });
      return this.findOne(id);
    });
  }

  /**
   * Calls it off: every unpaid bill is cancelled. Refused while anything
   * has been paid (cancel those receipts, i.e. refund, first).
   */
  cancel(id: string, reason: string) {
    return this.ds.runInTransaction(async () => {
      const collection = await this.lock(id);
      this.assertStatus(collection, [
        CollectionStatus.OPEN,
        CollectionStatus.CLOSED,
      ]);
      const roster = await this.roster(id);
      if (roster.some((m) => m.invoiceId && m.billed > m.outstanding)) {
        throw new ConflictException({
          message:
            'Some families have paid: cancel their receipts (refund) first',
          code: 'COLLECTION_HAS_PAYMENTS',
        });
      }
      for (const m of roster) {
        if (m.invoiceId) await this.cancelBill(m.invoiceId, reason);
      }
      await this.collections.patch(id, {
        status: CollectionStatus.CANCELLED,
        cancelledAt: new Date(),
      });
      await this.audit.record({
        action: AUDIT_ACTIONS.COLLECTION_CANCELLED,
        entityType: 'collection',
        entityId: id,
        after: {
          reason,
          cancelledBills: roster.filter((m) => m.invoiceId).length,
        },
      });
      return this.findOne(id);
    });
  }

  /**
   * Bills more students: late admissions, or a family joining at the
   * counter. Students already billed are left as they are.
   */
  addMembers(id: string, dto: AddCollectionMembersDto) {
    return this.ds.runInTransaction(async () => {
      const collection = await this.lock(id);
      this.assertStatus(collection, [CollectionStatus.OPEN]);
      const existing = new Map(
        (
          await this.members.find({
            where: { collectionId: id, studentId: In(dto.studentIds) },
          })
        ).map((m) => [m.studentId, m]),
      );
      const year = await this.academicYears.findCurrent();
      for (const studentId of new Set(dto.studentIds)) {
        let member = existing.get(studentId);
        if (member?.status === CollectionMemberStatus.BILLED) continue;
        if (!member) {
          const enrollment = year
            ? await this.enrollments.findForStudentYear(studentId, year.id)
            : null;
          member = await this.members.saveNew({
            collectionId: id,
            studentId,
            enrollmentId: enrollment?.id ?? null,
            status: CollectionMemberStatus.PENDING,
            invoiceId: null,
            respondedBy: null,
            respondedAt: null,
          });
        }
        await this.bill(collection, member, true);
      }
      return this.findOne(id);
    });
  }

  /** A due reminder to every family billed and not yet paid. */
  async remind(id: string): Promise<{ sent: number }> {
    const collection = await this.get(id);
    this.assertStatus(collection, LIVE);
    const unpaid = (await this.roster(id)).filter(
      (m) => m.invoiceId && m.outstanding > 0,
    );
    for (const m of unpaid) {
      await this.events.record(DOMAIN_EVENTS.FEES_DUE_REMINDER, {
        invoiceId: m.invoiceId,
        invoiceNumber: collection.title,
        studentId: m.studentId,
        dueDate: collection.dueDate,
        outstanding: m.outstanding,
        reminder: 0,
      });
    }
    return { sent: unpaid.length };
  }

  // --- Parents (portal; the caller checked the child is theirs) -------------

  /** What a child is part of: open or closed, not drafts or cancelled. */
  async forStudent(studentId: string) {
    const mine = await this.members.find({
      where: { studentId },
      relations: { collection: true, invoice: true },
      order: { createdAt: 'DESC' },
    });
    return mine
      .filter((m) => m.collection && LIVE.includes(m.collection.status))
      .map((m) => {
        const c = m.collection!;
        const outstanding = this.outstandingOf(m);
        return {
          id: c.id,
          title: c.title,
          description: c.description,
          amount: c.amount,
          dueDate: c.dueDate,
          mode: c.mode,
          status: c.status,
          memberStatus: m.status,
          invoiceId: m.invoiceId,
          outstanding,
          paid: m.status === CollectionMemberStatus.BILLED && outstanding === 0,
        };
      });
  }

  /** The family joins an optional collection: the child is billed. */
  join(studentId: string, collectionId: string) {
    return this.ds.runInTransaction(async () => {
      const { collection, member } = await this.memberOf(
        studentId,
        collectionId,
      );
      if (collection.status !== CollectionStatus.OPEN) {
        throw new ConflictException({
          message: 'This is closed for joining',
          code: 'COLLECTION_CLOSED',
        });
      }
      if (member.status !== CollectionMemberStatus.BILLED) {
        await this.bill(collection, member, true);
      }
      return (await this.forStudent(studentId)).find(
        (c) => c.id === collectionId,
      )!;
    });
  }

  /**
   * The family says no to an optional collection. An unpaid bill from
   * joining earlier is cancelled; a paid one can't be undone here.
   */
  decline(studentId: string, collectionId: string) {
    return this.ds.runInTransaction(async () => {
      const { collection, member } = await this.memberOf(
        studentId,
        collectionId,
      );
      if (collection.mode !== CollectionMode.OPTIONAL) {
        throw new BadRequestException({
          message: 'This payment is required',
          code: 'COLLECTION_REQUIRED',
        });
      }
      if (collection.status !== CollectionStatus.OPEN) {
        throw new ConflictException({
          message: 'This is closed for changes',
          code: 'COLLECTION_CLOSED',
        });
      }
      if (member.invoiceId) {
        const invoice = await this.invoices.findById(member.invoiceId);
        if (invoice.allocatedTotal - invoice.refundedTotal > 0) {
          throw new ConflictException({
            message: 'Already paid: ask the school for a refund',
            code: 'COLLECTION_ALREADY_PAID',
          });
        }
        await this.cancelBill(member.invoiceId, 'Declined by the family');
      }
      await this.members.patch(member.id, {
        status: CollectionMemberStatus.DECLINED,
        invoiceId: null,
        respondedBy: this.context.current().userId,
        respondedAt: new Date(),
      });
      return (await this.forStudent(studentId)).find(
        (c) => c.id === collectionId,
      )!;
    });
  }

  // --- Helpers ---------------------------------------------------------------

  private async bill(
    collection: Collection,
    member: CollectionMember,
    responded: boolean,
  ): Promise<void> {
    const invoice = await this.invoices.create({
      studentId: member.studentId,
      dueDate: collection.dueDate,
      note: collection.title,
      lines: [{ description: collection.title, amount: collection.amount }],
    });
    await this.members.patch(member.id, {
      status: CollectionMemberStatus.BILLED,
      invoiceId: invoice.id,
      ...(responded && {
        respondedBy: this.context.current().userId,
        respondedAt: new Date(),
      }),
    });
  }

  private async cancelBill(invoiceId: string, reason: string) {
    const invoice = await this.invoices.findById(invoiceId);
    if (invoice.status !== InvoiceStatus.CANCELLED) {
      await this.invoices.cancel(invoiceId, reason);
    }
  }

  private outstandingOf(m: CollectionMember): number {
    if (!m.invoice || m.invoice.status === InvoiceStatus.CANCELLED) return 0;
    return invoiceOutstanding(m.invoice);
  }

  private async roster(collectionId: string): Promise<CollectionMemberView[]> {
    const rows = await this.members.find({
      where: { collectionId },
      relations: { student: true, invoice: true },
    });
    const enrollments = new Map(
      (
        await this.enrollments.findByIds(
          rows.map((r) => r.enrollmentId).filter((x): x is string => !!x),
        )
      ).map((e) => [e.id, e]),
    );
    return rows
      .map((m) => {
        const e = m.enrollmentId ? enrollments.get(m.enrollmentId) : undefined;
        const live =
          !!m.invoice && m.invoice.status !== InvoiceStatus.CANCELLED;
        const outstanding = this.outstandingOf(m);
        return {
          id: m.id,
          studentId: m.studentId,
          studentName: m.student?.fullName ?? '',
          admissionNumber: m.student?.admissionNumber ?? '',
          className: e?.schoolClass?.name ?? null,
          sectionName: e?.section?.name ?? null,
          status: m.status,
          invoiceId: m.invoiceId,
          billed: live ? m.invoice!.netTotal : 0,
          outstanding,
          paid: live && outstanding === 0,
          respondedAt: m.respondedAt,
        };
      })
      .sort(
        (a, b) =>
          (a.className ?? '').localeCompare(b.className ?? '') ||
          (a.sectionName ?? '').localeCompare(b.sectionName ?? '') ||
          a.studentName.localeCompare(b.studentName),
      );
  }

  private async paidCounts(ids: string[]): Promise<Map<string, number>> {
    if (!ids.length) return new Map();
    const rows = await this.members.find({
      where: {
        collectionId: In(ids),
        status: CollectionMemberStatus.BILLED,
      },
      relations: { invoice: true },
    });
    const out = new Map<string, number>();
    for (const m of rows) {
      if (m.invoice?.status === InvoiceStatus.PAID) {
        out.set(m.collectionId, (out.get(m.collectionId) ?? 0) + 1);
      }
    }
    return out;
  }

  private async memberOf(studentId: string, collectionId: string) {
    const collection = await this.lock(collectionId);
    const member = await this.members.findOne({
      where: { collectionId, studentId },
    });
    if (!member || !LIVE.includes(collection.status)) {
      throw new NotFoundException(`Collection "${collectionId}" not found`);
    }
    return { collection, member };
  }

  private async get(id: string): Promise<Collection> {
    const c = await this.collections.findById(id);
    if (!c) throw new NotFoundException(`Collection "${id}" not found`);
    return c;
  }

  private async lock(id: string): Promise<Collection> {
    const c = await this.collections.lock(id);
    if (!c) throw new NotFoundException(`Collection "${id}" not found`);
    return c;
  }

  private assertStatus(c: Collection, allowed: CollectionStatus[]) {
    if (!allowed.includes(c.status)) {
      throw new ConflictException({
        message: `Not possible while the collection is ${c.status}`,
        code: 'COLLECTION_WRONG_STATUS',
      });
    }
  }

  private async assertSections(ids: string[]) {
    const year = await this.academicYears.findCurrent();
    if (!year) {
      throw new ConflictException({
        message: 'There is no current session',
        code: 'NO_CURRENT_YEAR',
      });
    }
    const current = new Set(
      (await this.sections.findInYear(year.id)).map((s) => s.id),
    );
    const unknown = ids.find((id) => !current.has(id));
    if (unknown) {
      throw new BadRequestException({
        message: 'Pick sections of the current session',
        code: 'SECTION_NOT_CURRENT',
      });
    }
  }
}
