import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { RequestContext } from '~/shared/request-context/request-context.service';
import { writeSheet } from '~/shared/spreadsheet/spreadsheet';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { AcademicYearService } from '~/modules/academic-years/academic-year.service';
import { DOMAIN_EVENTS } from '~/modules/domain-events/domain-events';
import { DomainEventService } from '~/modules/domain-events/domain-event.service';
import { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import { InvoiceStatus } from '~/modules/fees/enums/fee.enum';
import { invoiceOutstanding } from '~/modules/fees/services/invoice-totals.service';
import { InvoiceService } from '~/modules/fees/services/invoice.service';
import { FileService, type IncomingFile } from '~/modules/files/file.service';
import { SectionService } from '~/modules/sections/section.service';
import { SettingsService } from '~/modules/settings/services/settings.service';
import {
  CreateOlympiadDto,
  FilterOlympiadDto,
  UpdateOlympiadDto,
} from '../dto/olympiad.dto';
import {
  Olympiad,
  OlympiadRegistration,
  OlympiadRegistrationStatus,
  OlympiadStatus,
} from '../entities/olympiad.entity';
import {
  OlympiadRegistrationRepository,
  OlympiadRepository,
} from '../repositories/olympiad.repositories';

/** Sections the caller reaches (null = all). */
type Scope = string[] | null;

const LIVE = [OlympiadStatus.OPEN, OlympiadStatus.CLOSED];

const reachesAny = (scope: Scope, ids: string[]) =>
  scope === null || ids.some((id) => scope.includes(id));

/** What a registration's bill stands at (free ones count as paid). */
function billOf(r: OlympiadRegistration) {
  const live =
    !!r.invoice &&
    r.invoice.status !== InvoiceStatus.CANCELLED &&
    r.status === OlympiadRegistrationStatus.REGISTERED;
  const billed = live ? r.invoice!.netTotal : 0;
  const outstanding = live ? invoiceOutstanding(r.invoice!) : 0;
  return {
    billed,
    outstanding,
    paid:
      r.status === OlympiadRegistrationStatus.REGISTERED && outstanding <= 0,
    /** Any money taken (decides whether it can still be withdrawn). */
    paidSome:
      !!r.invoice && r.invoice.allocatedTotal - r.invoice.refundedTotal > 0,
  };
}

/**
 * Olympiads (learning, Phase D): staff describe a competitive exam (who
 * runs it, dates, fee, syllabus and sample papers) for some sections;
 * publishing tells those families. Families register their child in the
 * portal until the deadline; a fee bills the child an ordinary invoice,
 * so online payment, counter receipts and dues work unchanged. Teachers
 * reach the sections they teach in; publishing one with a fee needs
 * `fees:bill`, like any other bill.
 */
@Injectable()
export class OlympiadService {
  constructor(
    private readonly olympiads: OlympiadRepository,
    private readonly registrations: OlympiadRegistrationRepository,
    private readonly invoices: InvoiceService,
    private readonly sections: SectionService,
    private readonly academicYears: AcademicYearService,
    private readonly enrollments: EnrollmentService,
    private readonly files: FileService,
    private readonly settings: SettingsService,
    private readonly events: DomainEventService,
    private readonly context: RequestContext,
    @Inject(TENANT_DATASOURCE) private readonly ds: TenantDataSourceProxy,
  ) {}

  // --- Staff ---------------------------------------------------------------

  /** This session's sections, with class names (the caller's reach). */
  async sectionOptions(scope: Scope) {
    const year = await this.academicYears.findCurrent();
    if (!year) return [];
    const page = await this.sections.findFiltered(
      { academicYearId: year.id, page: 1, limit: 100 },
      scope,
    );
    return page.items.map((s) => ({
      sectionId: s.id,
      sectionName: s.name,
      className: s.schoolClass?.name ?? '',
    }));
  }

  async list(filter: FilterOlympiadDto, scope: Scope) {
    const rows = await this.olympiads.findIn(
      scope,
      filter.status ? [filter.status] : undefined,
    );
    const regs = await this.registrations.forOlympiads(rows.map((o) => o.id));
    return rows.map((o) => {
      const mine = regs.filter(
        (r) =>
          r.olympiadId === o.id &&
          r.status === OlympiadRegistrationStatus.REGISTERED &&
          (scope === null || scope.includes(r.sectionId)),
      );
      return {
        ...this.summary(o),
        registered: mine.length,
        paid: mine.filter((r) => billOf(r).paid).length,
      };
    });
  }

  /** The olympiad, its files, and who registered (in the caller's reach). */
  async detail(id: string, scope: Scope) {
    const o = await this.find(id, scope);
    const names = new Map(
      (await this.sectionOptions(null)).map((s) => [s.sectionId, s]),
    );
    const roster = (await this.registrations.forOlympiad(id))
      .filter((r) => scope === null || scope.includes(r.sectionId))
      .map((r) => {
        const s = names.get(r.sectionId);
        const bill = billOf(r);
        return {
          id: r.id,
          studentId: r.studentId,
          name: r.student?.fullName ?? '',
          admissionNumber: r.student?.admissionNumber ?? '',
          className: s?.className ?? '',
          sectionName: s?.sectionName ?? '',
          status: r.status,
          registeredAt: r.registeredAt,
          withdrawnAt: r.withdrawnAt,
          invoiceId: r.invoiceId,
          billed: bill.billed,
          outstanding: bill.outstanding,
          paid: bill.paid,
          paidAt: r.paidAt,
          receiptNumber: r.receiptNumber,
        };
      })
      .sort(
        (a, b) =>
          Number(a.status !== OlympiadRegistrationStatus.REGISTERED) -
            Number(b.status !== OlympiadRegistrationStatus.REGISTERED) ||
          a.className.localeCompare(b.className, undefined, {
            numeric: true,
          }) ||
          a.sectionName.localeCompare(b.sectionName) ||
          a.name.localeCompare(b.name),
      );
    const registered = roster.filter(
      (r) => r.status === OlympiadRegistrationStatus.REGISTERED,
    );
    return {
      ...this.summary(o),
      sections: o.sectionIds.map((sid) => ({
        sectionId: sid,
        className: names.get(sid)?.className ?? '',
        sectionName: names.get(sid)?.sectionName ?? '',
      })),
      fileLinks: await this.links(o.fileIds),
      totals: {
        registered: registered.length,
        paid: registered.filter((r) => r.paid).length,
        expected: registered.reduce((n, r) => n + r.billed, 0),
        collected: registered.reduce((n, r) => n + r.billed - r.outstanding, 0),
      },
      roster,
    };
  }

  async upload(file: IncomingFile): Promise<{ fileId: string }> {
    return { fileId: (await this.files.upload(file, 'learning')).id };
  }

  async create(dto: CreateOlympiadDto, scope: Scope) {
    await this.checkSections(dto.sectionIds, scope);
    this.checkDates(dto.examDate, dto.registrationDeadline);
    await this.checkFiles(dto.fileIds ?? []);
    const o = await this.olympiads.saveNew({
      title: dto.title.trim(),
      organiser: dto.organiser.trim(),
      subject: dto.subject?.trim() ?? '',
      description: dto.description?.trim() ?? '',
      website: dto.website?.trim() || null,
      examDate: dto.examDate,
      registrationDeadline: dto.registrationDeadline,
      fee: dto.fee,
      sectionIds: [...new Set(dto.sectionIds)],
      fileIds: [...new Set(dto.fileIds ?? [])],
      status: OlympiadStatus.DRAFT,
      createdBy: this.context.current().userId ?? null,
      publishedAt: null,
    });
    return this.detail(o.id, scope);
  }

  /** Drafts only: what families were told doesn't change under them. */
  async update(id: string, dto: UpdateOlympiadDto, scope: Scope) {
    const o = await this.manageable(id, scope);
    this.assertStatus(o, [OlympiadStatus.DRAFT]);
    if (dto.sectionIds) await this.checkSections(dto.sectionIds, scope);
    this.checkDates(
      dto.examDate ?? o.examDate,
      dto.registrationDeadline ?? o.registrationDeadline,
    );
    if (dto.fileIds) await this.checkFiles(dto.fileIds);
    await this.olympiads.patch(id, {
      ...(dto.title !== undefined && { title: dto.title.trim() }),
      ...(dto.organiser !== undefined && { organiser: dto.organiser.trim() }),
      ...(dto.subject !== undefined && { subject: dto.subject.trim() }),
      ...(dto.description !== undefined && {
        description: dto.description.trim(),
      }),
      ...(dto.website !== undefined && {
        website: dto.website.trim() || null,
      }),
      ...(dto.examDate !== undefined && { examDate: dto.examDate }),
      ...(dto.registrationDeadline !== undefined && {
        registrationDeadline: dto.registrationDeadline,
      }),
      ...(dto.fee !== undefined && { fee: dto.fee }),
      ...(dto.sectionIds && { sectionIds: [...new Set(dto.sectionIds)] }),
      ...(dto.fileIds && { fileIds: [...new Set(dto.fileIds)] }),
    });
    return this.detail(id, scope);
  }

  async remove(id: string, scope: Scope): Promise<void> {
    const o = await this.manageable(id, scope);
    this.assertStatus(o, [OlympiadStatus.DRAFT]);
    await this.olympiads.deleteById(id);
  }

  /**
   * Opens registration and tells the sections' families. One with a fee
   * bills families, so it needs `fees:bill` (`canBill`).
   */
  publish(id: string, scope: Scope, canBill: boolean) {
    return this.ds.runInTransaction(async () => {
      await this.manageable(id, scope);
      const o = (await this.olympiads.lock(id))!;
      this.assertStatus(o, [OlympiadStatus.DRAFT]);
      if (o.fee > 0 && !canBill) {
        throw new ForbiddenException({
          message:
            'An olympiad with a fee bills families: someone who can bill fees must publish it',
          code: 'OLYMPIAD_FEE_NEEDS_BILLING',
        });
      }
      if (o.registrationDeadline < (await this.settings.today())) {
        throw new BadRequestException({
          message: 'The registration deadline has passed',
          code: 'OLYMPIAD_DATES_INVALID',
        });
      }
      const students = (
        await Promise.all(
          o.sectionIds.map((s) => this.enrollments.findActiveInSection(s)),
        )
      )
        .flat()
        .map((e) => e.studentId);
      await this.olympiads.patch(id, {
        status: OlympiadStatus.OPEN,
        publishedAt: new Date(),
      });
      await this.events.record(DOMAIN_EVENTS.OLYMPIAD_PUBLISHED, {
        olympiadId: id,
        title: o.title,
        organiser: o.organiser,
        examDate: o.examDate,
        deadline: o.registrationDeadline,
        fee: o.fee,
        studentIds: [...new Set(students)],
      });
      return this.detail(id, scope);
    });
  }

  /** Stops registration early; registrations and bills stay. */
  close(id: string, scope: Scope) {
    return this.ds.runInTransaction(async () => {
      await this.manageable(id, scope);
      const o = (await this.olympiads.lock(id))!;
      this.assertStatus(o, [OlympiadStatus.OPEN]);
      await this.olympiads.patch(id, { status: OlympiadStatus.CLOSED });
      return this.detail(id, scope);
    });
  }

  /**
   * Calls it off: unpaid bills are cancelled and registered families
   * told. Refused while anyone has paid (refund their receipts first).
   */
  cancel(id: string, reason: string, scope: Scope) {
    return this.ds.runInTransaction(async () => {
      await this.manageable(id, scope);
      const o = (await this.olympiads.lock(id))!;
      this.assertStatus(o, LIVE);
      const regs = (await this.registrations.forOlympiad(id)).filter(
        (r) => r.status === OlympiadRegistrationStatus.REGISTERED,
      );
      if (regs.some((r) => billOf(r).paidSome)) {
        throw new ConflictException({
          message:
            'Some families have paid: cancel their receipts (refund) first',
          code: 'OLYMPIAD_HAS_PAYMENTS',
        });
      }
      for (const r of regs) {
        if (r.invoiceId) await this.cancelBill(r.invoiceId, reason);
      }
      await this.olympiads.patch(id, { status: OlympiadStatus.CANCELLED });
      if (regs.length) {
        await this.events.record(DOMAIN_EVENTS.OLYMPIAD_CANCELLED, {
          olympiadId: id,
          title: o.title,
          reason,
          studentIds: regs.map((r) => r.studentId),
        });
      }
      return this.detail(id, scope);
    });
  }

  /** Registered students as a workbook, to send to the organiser. */
  async exportSheet(id: string, scope: Scope): Promise<Buffer> {
    const d = await this.detail(id, scope);
    type Row = {
      admissionNumber: string;
      name: string;
      className: string;
      sectionName: string;
      registeredOn: string;
      fee: number;
      paid: string;
      receipt: string;
    };
    return writeSheet<Row>(
      [
        { key: 'admissionNumber', header: 'Student ID' },
        { key: 'name', header: 'Student', width: 28 },
        { key: 'className', header: 'Class' },
        { key: 'sectionName', header: 'Section' },
        { key: 'registeredOn', header: 'Registered on' },
        { key: 'fee', header: 'Fee' },
        { key: 'paid', header: 'Paid' },
        { key: 'receipt', header: 'Receipt' },
      ],
      d.roster
        .filter((r) => r.status === OlympiadRegistrationStatus.REGISTERED)
        .map((r) => ({
          admissionNumber: r.admissionNumber,
          name: r.name,
          className: r.className,
          sectionName: r.sectionName,
          registeredOn: r.registeredAt.toISOString().slice(0, 10),
          fee: r.billed / 100,
          paid: r.paid ? 'Yes' : 'No',
          receipt: r.receiptNumber ?? '',
        })),
      'Registrations',
    );
  }

  // --- Families (portal; the caller checked the child is theirs) -----------

  /**
   * Olympiads for the child's section (open or closed), plus any the
   * child registered for, with where the registration stands.
   */
  async forStudent(studentId: string, sectionId: string | null) {
    const today = await this.settings.today();
    const mine = new Map(
      (await this.registrations.forStudent(studentId)).map((r) => [
        r.olympiadId,
        r,
      ]),
    );
    const rows = (
      await this.olympiads.findIn(sectionId ? [sectionId] : [], LIVE)
    ).filter((o) => o.status !== OlympiadStatus.CANCELLED);
    const extra = [...mine.keys()].filter(
      (id) => !rows.some((o) => o.id === id),
    );
    for (const id of extra) {
      const o = await this.olympiads.findById(id);
      if (o && o.status !== OlympiadStatus.DRAFT) rows.push(o);
    }
    rows.sort((a, b) => b.examDate.localeCompare(a.examDate));
    return Promise.all(
      rows.map(async (o) => {
        const r = mine.get(o.id);
        const bill = r ? billOf(r) : null;
        return {
          ...this.summary(o),
          files: await this.links(o.fileIds),
          canRegister:
            o.status === OlympiadStatus.OPEN &&
            !!sectionId &&
            o.sectionIds.includes(sectionId) &&
            today <= o.registrationDeadline,
          registration:
            r && bill
              ? {
                  status: r.status,
                  registeredAt: r.registeredAt,
                  invoiceId:
                    r.status === OlympiadRegistrationStatus.REGISTERED
                      ? r.invoiceId
                      : null,
                  outstanding: bill.outstanding,
                  paid: bill.paid,
                  paidAt: r.paidAt,
                  receiptId: r.receiptId,
                  receiptNumber: r.receiptNumber,
                  canWithdraw:
                    r.status === OlympiadRegistrationStatus.REGISTERED &&
                    o.status === OlympiadStatus.OPEN &&
                    today <= o.registrationDeadline &&
                    !bill.paidSome,
                }
              : null,
        };
      }),
    );
  }

  /** Registers the child; a fee bills them. Registering twice is a no-op. */
  register(studentId: string, sectionId: string | null, olympiadId: string) {
    return this.ds.runInTransaction(async () => {
      const o = await this.olympiads.lock(olympiadId);
      if (
        !o ||
        o.status === OlympiadStatus.DRAFT ||
        !sectionId ||
        !o.sectionIds.includes(sectionId)
      ) {
        throw new NotFoundException(`Olympiad "${olympiadId}" not found`);
      }
      const existing = await this.registrations.findOneFor(
        olympiadId,
        studentId,
      );
      if (existing?.status !== OlympiadRegistrationStatus.REGISTERED) {
        await this.assertRegistrationOpen(o);
        const invoiceId = o.fee > 0 ? await this.bill(o, studentId) : null;
        const data = {
          status: OlympiadRegistrationStatus.REGISTERED,
          sectionId,
          invoiceId,
          registeredBy: this.context.current().userId ?? null,
          registeredAt: new Date(),
          withdrawnAt: null,
          paidAt: null,
          receiptId: null,
          receiptNumber: null,
        };
        if (existing) await this.registrations.patch(existing.id, data);
        else
          await this.registrations.saveNew({
            olympiadId,
            studentId,
            ...data,
          });
      }
      return (await this.forStudent(studentId, sectionId)).find(
        (x) => x.id === olympiadId,
      )!;
    });
  }

  /** Before the deadline and before paying: the unpaid bill is cancelled. */
  withdraw(studentId: string, sectionId: string | null, olympiadId: string) {
    return this.ds.runInTransaction(async () => {
      const o = await this.olympiads.lock(olympiadId);
      const r = await this.registrations.findOneFor(olympiadId, studentId);
      if (!o || !r || r.status !== OlympiadRegistrationStatus.REGISTERED) {
        throw new NotFoundException('Registration not found');
      }
      await this.assertRegistrationOpen(o);
      if (billOf(r).paidSome) {
        throw new ConflictException({
          message: 'Already paid: ask the school for a refund',
          code: 'OLYMPIAD_ALREADY_PAID',
        });
      }
      if (r.invoiceId) {
        await this.cancelBill(r.invoiceId, 'Olympiad registration withdrawn');
      }
      await this.registrations.patch(r.id, {
        status: OlympiadRegistrationStatus.WITHDRAWN,
        invoiceId: null,
        withdrawnAt: new Date(),
        paidAt: null,
        receiptId: null,
        receiptNumber: null,
      });
      return (await this.forStudent(studentId, sectionId)).find(
        (x) => x.id === olympiadId,
      )!;
    });
  }

  // --- Helpers ---------------------------------------------------------------

  private summary(o: Olympiad) {
    return {
      id: o.id,
      title: o.title,
      organiser: o.organiser,
      subject: o.subject,
      description: o.description,
      website: o.website,
      examDate: o.examDate,
      registrationDeadline: o.registrationDeadline,
      fee: o.fee,
      sectionIds: o.sectionIds,
      status: o.status,
      files: o.fileIds.length,
      publishedAt: o.publishedAt,
      createdAt: o.createdAt,
    };
  }

  private async links(fileIds: string[]) {
    const links: { fileId: string; name: string; url: string }[] = [];
    for (const fileId of fileIds) {
      const file = await this.files.findById(fileId).catch(() => null);
      if (!file) continue;
      links.push({
        fileId,
        name: file.originalName,
        url: await this.files.getDownloadUrl(fileId),
      });
    }
    return links;
  }

  private async bill(o: Olympiad, studentId: string): Promise<string> {
    const label = `Olympiad: ${o.title}`.slice(0, 200);
    const invoice = await this.invoices.create({
      studentId,
      dueDate: o.registrationDeadline,
      note: label,
      lines: [{ description: label, amount: o.fee }],
    });
    return invoice.id;
  }

  private async cancelBill(invoiceId: string, reason: string) {
    const invoice = await this.invoices.findById(invoiceId);
    if (invoice.status !== InvoiceStatus.CANCELLED) {
      await this.invoices.cancel(invoiceId, reason);
    }
  }

  private async assertRegistrationOpen(o: Olympiad) {
    if (
      o.status !== OlympiadStatus.OPEN ||
      (await this.settings.today()) > o.registrationDeadline
    ) {
      throw new ConflictException({
        message: 'Registration is closed',
        code: 'OLYMPIAD_REGISTRATION_CLOSED',
      });
    }
  }

  /** Visible to the caller: for at least one section they reach. */
  private async find(id: string, scope: Scope): Promise<Olympiad> {
    const o = await this.olympiads.findById(id);
    if (!o || !reachesAny(scope, o.sectionIds)) {
      throw new NotFoundException(`Olympiad "${id}" not found`);
    }
    return o;
  }

  /** Changing it needs every one of its sections in reach. */
  private async manageable(id: string, scope: Scope): Promise<Olympiad> {
    const o = await this.find(id, scope);
    if (scope !== null && o.sectionIds.some((s) => !scope.includes(s))) {
      throw new NotFoundException(`Olympiad "${id}" not found`);
    }
    return o;
  }

  private assertStatus(o: Olympiad, allowed: OlympiadStatus[]) {
    if (!allowed.includes(o.status)) {
      throw new ConflictException({
        message: `Not possible while the olympiad is ${o.status}`,
        code: 'OLYMPIAD_WRONG_STATUS',
      });
    }
  }

  private checkDates(examDate: string, deadline: string) {
    if (deadline > examDate) {
      throw new BadRequestException({
        message: 'Registration must close on or before the exam date',
        code: 'OLYMPIAD_DATES_INVALID',
      });
    }
  }

  private async checkSections(ids: string[], scope: Scope) {
    const allowed = new Set(
      (await this.sectionOptions(scope)).map((s) => s.sectionId),
    );
    if (ids.some((id) => !allowed.has(id))) {
      throw new BadRequestException({
        message: 'Pick sections of the current session that you teach',
        code: 'SECTION_NOT_CURRENT',
      });
    }
  }

  private async checkFiles(fileIds: string[]) {
    for (const fileId of fileIds) {
      const file = await this.files.findById(fileId).catch(() => null);
      if (!file || file.purpose !== 'learning') {
        throw new BadRequestException({
          message: 'Attach files uploaded for the olympiad',
          code: 'OLYMPIAD_FILE_INVALID',
        });
      }
    }
  }
}
