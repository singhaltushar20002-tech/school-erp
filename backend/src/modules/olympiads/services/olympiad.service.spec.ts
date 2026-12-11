import type { AcademicYearService } from '~/modules/academic-years/academic-year.service';
import type { DomainEventService } from '~/modules/domain-events/domain-event.service';
import type { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import { InvoiceStatus } from '~/modules/fees/enums/fee.enum';
import type { InvoiceService } from '~/modules/fees/services/invoice.service';
import type { FileService } from '~/modules/files/file.service';
import type { SectionService } from '~/modules/sections/section.service';
import type { SettingsService } from '~/modules/settings/services/settings.service';
import type { RequestContext } from '~/shared/request-context/request-context.service';
import { fakeTenantDataSource } from '~/tenancy/tenant-datasource.testing';
import {
  Olympiad,
  OlympiadRegistration,
  OlympiadRegistrationStatus,
  OlympiadStatus,
} from '../entities/olympiad.entity';
import type {
  OlympiadRegistrationRepository,
  OlympiadRepository,
} from '../repositories/olympiad.repositories';
import { OlympiadService } from './olympiad.service';

const SEC = 'sec-5a';
const TODAY = '2026-12-11';

function setup(o: Partial<Olympiad> = {}) {
  const olympiad = {
    id: 'o-1',
    title: 'Maths Olympiad',
    organiser: 'SOF',
    subject: 'Maths',
    description: '',
    website: null,
    examDate: '2027-01-20',
    registrationDeadline: '2026-12-20',
    fee: 125_00,
    sectionIds: [SEC],
    fileIds: [],
    status: OlympiadStatus.OPEN,
    createdBy: 't',
    publishedAt: new Date(),
    createdAt: new Date(),
    ...o,
  } as Olympiad;
  const regs: OlympiadRegistration[] = [];
  const invoices = new Map<
    string,
    {
      id: string;
      status: InvoiceStatus;
      netTotal: number;
      adjustedTotal: number;
      allocatedTotal: number;
      refundedTotal: number;
    }
  >();
  const withInvoice = (r: OlympiadRegistration) =>
    ({
      ...r,
      invoice: r.invoiceId ? (invoices.get(r.invoiceId) ?? null) : null,
    }) as OlympiadRegistration;
  const repo = {
    lock: jest.fn(() => Promise.resolve(olympiad)),
    findById: jest.fn(() => Promise.resolve(olympiad)),
    findIn: jest.fn(() => Promise.resolve([olympiad])),
    patch: jest.fn((_id: string, p: Partial<Olympiad>) => {
      Object.assign(olympiad, p);
      return Promise.resolve();
    }),
  };
  const regRepo = {
    findOneFor: jest.fn((_o: string, s: string) => {
      const r = regs.find((x) => x.studentId === s);
      return Promise.resolve(r ? withInvoice(r) : null);
    }),
    forStudent: jest.fn((s: string) =>
      Promise.resolve(regs.filter((x) => x.studentId === s).map(withInvoice)),
    ),
    forOlympiad: jest.fn(() => Promise.resolve(regs.map(withInvoice))),
    saveNew: jest.fn((d: Partial<OlympiadRegistration>) => {
      const row = { ...d, id: `r-${regs.length + 1}` } as OlympiadRegistration;
      regs.push(row);
      return Promise.resolve(row);
    }),
    patch: jest.fn((id: string, p: Partial<OlympiadRegistration>) => {
      Object.assign(
        regs.find((r) => r.id === id)!,
        p,
      );
      return Promise.resolve();
    }),
  };
  const invoiceService = {
    create: jest.fn((d: { lines: { amount: number }[] }) => {
      const id = `inv-${invoices.size + 1}`;
      invoices.set(id, {
        id,
        status: InvoiceStatus.OPEN,
        netTotal: d.lines[0].amount,
        adjustedTotal: 0,
        allocatedTotal: 0,
        refundedTotal: 0,
      });
      return Promise.resolve({ id });
    }),
    findById: jest.fn((id: string) => Promise.resolve(invoices.get(id))),
    cancel: jest.fn((id: string) => {
      invoices.get(id)!.status = InvoiceStatus.CANCELLED;
      return Promise.resolve();
    }),
  };
  const events = {
    record: jest.fn<Promise<void>, [string, unknown]>(() => Promise.resolve()),
  };
  const service = new OlympiadService(
    repo as unknown as OlympiadRepository,
    regRepo as unknown as OlympiadRegistrationRepository,
    invoiceService as unknown as InvoiceService,
    {
      findFiltered: () =>
        Promise.resolve({
          items: [{ id: SEC, name: 'A', schoolClass: { name: 'Class 5' } }],
        }),
    } as unknown as SectionService,
    {
      findCurrent: () => Promise.resolve({ id: 'y' }),
    } as unknown as AcademicYearService,
    {
      findActiveInSection: () =>
        Promise.resolve([{ studentId: 'aditi' }, { studentId: 'yash' }]),
    } as unknown as EnrollmentService,
    { findById: () => Promise.resolve(null) } as unknown as FileService,
    { today: () => Promise.resolve(TODAY) } as unknown as SettingsService,
    events as unknown as DomainEventService,
    {
      current: () => ({ userId: 'parent' }),
    } as unknown as RequestContext,
    fakeTenantDataSource(),
  );
  return { service, olympiad, regs, invoices, invoiceService, events };
}

describe('OlympiadService', () => {
  it('registering bills the fee once; registering again changes nothing', async () => {
    const { service, invoiceService } = setup();
    const first = await service.register('aditi', SEC, 'o-1');
    expect(first.registration).toMatchObject({
      status: OlympiadRegistrationStatus.REGISTERED,
      outstanding: 125_00,
      paid: false,
      canWithdraw: true,
    });
    await service.register('aditi', SEC, 'o-1');
    expect(invoiceService.create).toHaveBeenCalledTimes(1);
  });

  it('a free olympiad registers without a bill and counts as paid', async () => {
    const { service, invoiceService } = setup({ fee: 0 });
    const r = await service.register('aditi', SEC, 'o-1');
    expect(invoiceService.create).not.toHaveBeenCalled();
    expect(r.registration).toMatchObject({ paid: true, invoiceId: null });
  });

  it('refuses after the deadline, and for other sections', async () => {
    const late = setup({ registrationDeadline: '2026-12-10' });
    await expect(late.service.register('aditi', SEC, 'o-1')).rejects.toThrow(
      'Registration is closed',
    );
    const other = setup();
    await expect(
      other.service.register('aditi', 'sec-5b', 'o-1'),
    ).rejects.toThrow('not found');
  });

  it('withdrawing cancels the unpaid bill; a paid one cannot be withdrawn', async () => {
    const { service, invoices } = setup();
    await service.register('aditi', SEC, 'o-1');
    const out = await service.withdraw('aditi', SEC, 'o-1');
    expect(out.registration?.status).toBe(OlympiadRegistrationStatus.WITHDRAWN);
    expect(invoices.get('inv-1')!.status).toBe(InvoiceStatus.CANCELLED);

    await service.register('aditi', SEC, 'o-1');
    invoices.get('inv-2')!.allocatedTotal = 125_00;
    await expect(service.withdraw('aditi', SEC, 'o-1')).rejects.toMatchObject({
      response: { code: 'OLYMPIAD_ALREADY_PAID' },
    });
  });

  it('publishing a paid olympiad needs fees:bill, and tells the sections', async () => {
    const draft = setup({ status: OlympiadStatus.DRAFT });
    await expect(
      draft.service.publish('o-1', null, false),
    ).rejects.toMatchObject({
      response: { code: 'OLYMPIAD_FEE_NEEDS_BILLING' },
    });
    await draft.service.publish('o-1', null, true);
    expect(draft.olympiad.status).toBe(OlympiadStatus.OPEN);
    expect(draft.events.record).toHaveBeenCalledWith(
      'olympiad.published',
      expect.objectContaining({ studentIds: ['aditi', 'yash'] }),
    );
    const free = setup({ status: OlympiadStatus.DRAFT, fee: 0 });
    await free.service.publish('o-1', null, false);
    expect(free.olympiad.status).toBe(OlympiadStatus.OPEN);
  });

  it('cancelling is refused once anyone paid; otherwise unpaid bills are cancelled', async () => {
    const paid = setup();
    await paid.service.register('aditi', SEC, 'o-1');
    paid.invoices.get('inv-1')!.allocatedTotal = 125_00;
    await expect(
      paid.service.cancel('o-1', 'Postponed', null),
    ).rejects.toMatchObject({ response: { code: 'OLYMPIAD_HAS_PAYMENTS' } });

    const unpaid = setup();
    await unpaid.service.register('aditi', SEC, 'o-1');
    await unpaid.service.cancel('o-1', 'Postponed', null);
    expect(unpaid.invoices.get('inv-1')!.status).toBe(InvoiceStatus.CANCELLED);
    expect(unpaid.olympiad.status).toBe(OlympiadStatus.CANCELLED);
  });

  it('a teacher sees it only for sections they teach', async () => {
    const { service } = setup();
    await expect(service.detail('o-1', ['sec-6b'])).rejects.toThrow(
      'not found',
    );
  });
});
