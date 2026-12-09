import { fakeTenantDataSource } from '~/tenancy/tenant-datasource.testing';
import type { AcademicYearService } from '~/modules/academic-years/academic-year.service';
import type { AuditService } from '~/modules/audit/services/audit.service';
import type { DomainEventService } from '~/modules/domain-events/domain-event.service';
import type { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import { InvoiceStatus } from '~/modules/fees/enums/fee.enum';
import type { InvoiceService } from '~/modules/fees/services/invoice.service';
import type { SectionService } from '~/modules/sections/section.service';
import type { RequestContext } from '~/shared/request-context/request-context.service';
import {
  Collection,
  CollectionMember,
  CollectionMemberStatus,
  CollectionMode,
  CollectionStatus,
} from '../entities/collection.entity';
import type {
  CollectionMemberRepository,
  CollectionRepository,
} from '../repositories/collection.repositories';
import { CollectionService } from './collection.service';

type Inv = {
  id: string;
  status: InvoiceStatus;
  netTotal: number;
  adjustedTotal: number;
  allocatedTotal: number;
  refundedTotal: number;
};

function setup(mode: CollectionMode) {
  const collection = {
    id: 'c-1',
    title: 'Class 5 picnic',
    amount: 80000,
    dueDate: '2026-12-15',
    mode,
    status: CollectionStatus.DRAFT,
    sectionIds: ['sec-a'],
  } as Collection;
  const members: CollectionMember[] = [];
  const invoices = new Map<string, Inv>();
  let n = 0;
  const collections = {
    lock: jest.fn(() => Promise.resolve(collection)),
    findById: jest.fn(() => Promise.resolve(collection)),
    patch: jest.fn((_: string, p: Partial<Collection>) => {
      Object.assign(collection, p);
      return Promise.resolve();
    }),
  };
  const withInvoice = (m: CollectionMember) =>
    ({
      ...m,
      invoice: m.invoiceId ? invoices.get(m.invoiceId) : null,
    }) as CollectionMember;
  const memberRepo = {
    saveNew: jest.fn((d: Partial<CollectionMember>) => {
      const m = { ...d, id: `m-${members.length + 1}` } as CollectionMember;
      members.push(m);
      return Promise.resolve(m);
    }),
    patch: jest.fn((id: string, p: Partial<CollectionMember>) => {
      Object.assign(
        members.find((m) => m.id === id)!,
        p,
      );
      return Promise.resolve();
    }),
    find: jest.fn(
      (opts: { where: { studentId?: string; collectionId?: string } }) =>
        Promise.resolve(
          members
            .filter(
              (m) =>
                !opts.where.studentId ||
                typeof opts.where.studentId !== 'string' ||
                m.studentId === opts.where.studentId,
            )
            .map((m) => ({
              ...withInvoice(m),
              collection,
              student: { fullName: m.studentId, admissionNumber: 'A' },
            })),
        ),
    ),
    findOne: jest.fn((opts: { where: { studentId: string } }) =>
      Promise.resolve(
        members.find((m) => m.studentId === opts.where.studentId) ?? null,
      ),
    ),
  };
  const invoiceService = {
    create: jest.fn((dto: { lines: { amount: number }[] }) => {
      const inv: Inv = {
        id: `inv-${++n}`,
        status: InvoiceStatus.OPEN,
        netTotal: dto.lines[0].amount,
        adjustedTotal: 0,
        allocatedTotal: 0,
        refundedTotal: 0,
      };
      invoices.set(inv.id, inv);
      return Promise.resolve(inv);
    }),
    findById: jest.fn((id: string) => Promise.resolve(invoices.get(id))),
    cancel: jest.fn((id: string) => {
      invoices.get(id)!.status = InvoiceStatus.CANCELLED;
      return Promise.resolve();
    }),
  };
  const events = { record: jest.fn(() => Promise.resolve()) };
  const service = new CollectionService(
    collections as unknown as CollectionRepository,
    memberRepo as unknown as CollectionMemberRepository,
    invoiceService as unknown as InvoiceService,
    {
      findActiveInSection: () =>
        Promise.resolve([
          { id: 'e-1', studentId: 's-1' },
          { id: 'e-2', studentId: 's-2' },
        ]),
      findByIds: () => Promise.resolve([]),
    } as unknown as EnrollmentService,
    {} as SectionService,
    {} as AcademicYearService,
    events as unknown as DomainEventService,
    { record: jest.fn() } as unknown as AuditService,
    { current: () => ({ userId: 'u-1' }) } as unknown as RequestContext,
    fakeTenantDataSource(),
  );
  return { service, collection, members, invoices, invoiceService, events };
}

describe('CollectionService', () => {
  it('opening a required collection bills every student of the sections', async () => {
    const { service, collection, members, invoiceService, events } = setup(
      CollectionMode.REQUIRED,
    );
    await service.open('c-1');
    expect(collection.status).toBe(CollectionStatus.OPEN);
    expect(invoiceService.create).toHaveBeenCalledTimes(2);
    expect(invoiceService.create).toHaveBeenCalledWith({
      studentId: 's-1',
      dueDate: '2026-12-15',
      note: 'Class 5 picnic',
      lines: [{ description: 'Class 5 picnic', amount: 80000 }],
    });
    expect(members.map((m) => m.status)).toEqual([
      CollectionMemberStatus.BILLED,
      CollectionMemberStatus.BILLED,
    ]);
    expect(events.record).toHaveBeenCalledWith(
      'collection.opened',
      expect.objectContaining({ studentIds: ['s-1', 's-2'], optional: false }),
    );
  });

  it('an optional collection bills only those who join', async () => {
    const { service, members, invoiceService } = setup(CollectionMode.OPTIONAL);
    await service.open('c-1');
    expect(invoiceService.create).not.toHaveBeenCalled();
    expect(
      members.every((m) => m.status === CollectionMemberStatus.PENDING),
    ).toBe(true);

    const joined = await service.join('s-1', 'c-1');
    expect(joined.memberStatus).toBe(CollectionMemberStatus.BILLED);
    expect(joined.outstanding).toBe(80000);
    expect(invoiceService.create).toHaveBeenCalledTimes(1);
    // Joining twice doesn't bill twice.
    await service.join('s-1', 'c-1');
    expect(invoiceService.create).toHaveBeenCalledTimes(1);
  });

  it('declining after joining cancels the unpaid bill', async () => {
    const { service, invoices, members } = setup(CollectionMode.OPTIONAL);
    await service.open('c-1');
    await service.join('s-1', 'c-1');
    const invoiceId = members[0].invoiceId!;
    await service.decline('s-1', 'c-1');
    expect(invoices.get(invoiceId)!.status).toBe(InvoiceStatus.CANCELLED);
    expect(members[0].status).toBe(CollectionMemberStatus.DECLINED);
    expect(members[0].invoiceId).toBeNull();
  });

  it("can't decline once paid, nor decline a required one", async () => {
    const opt = setup(CollectionMode.OPTIONAL);
    await opt.service.open('c-1');
    await opt.service.join('s-1', 'c-1');
    opt.invoices.get(opt.members[0].invoiceId!)!.allocatedTotal = 80000;
    await expect(opt.service.decline('s-1', 'c-1')).rejects.toMatchObject({
      response: { code: 'COLLECTION_ALREADY_PAID' },
    });

    const req = setup(CollectionMode.REQUIRED);
    await req.service.open('c-1');
    await expect(req.service.decline('s-1', 'c-1')).rejects.toMatchObject({
      response: { code: 'COLLECTION_REQUIRED' },
    });
  });

  it('closed collections take no new joiners', async () => {
    const { service } = setup(CollectionMode.OPTIONAL);
    await service.open('c-1');
    await service.close('c-1');
    await expect(service.join('s-1', 'c-1')).rejects.toMatchObject({
      response: { code: 'COLLECTION_CLOSED' },
    });
  });

  it('cancelling cancels unpaid bills, but not once anyone paid', async () => {
    const a = setup(CollectionMode.REQUIRED);
    await a.service.open('c-1');
    await a.service.cancel('c-1', 'Rained off');
    expect(a.collection.status).toBe(CollectionStatus.CANCELLED);
    expect(
      [...a.invoices.values()].every(
        (i) => i.status === InvoiceStatus.CANCELLED,
      ),
    ).toBe(true);

    const b = setup(CollectionMode.REQUIRED);
    await b.service.open('c-1');
    b.invoices.get('inv-1')!.allocatedTotal = 80000;
    await expect(b.service.cancel('c-1', 'Rained off')).rejects.toMatchObject({
      response: { code: 'COLLECTION_HAS_PAYMENTS' },
    });
  });

  it('reminds only families with something still unpaid', async () => {
    const { service, invoices, events } = setup(CollectionMode.REQUIRED);
    await service.open('c-1');
    invoices.get('inv-1')!.allocatedTotal = 80000;
    events.record.mockClear();
    await expect(service.remind('c-1')).resolves.toEqual({ sent: 1 });
    expect(events.record).toHaveBeenCalledWith(
      'fees.due_reminder',
      expect.objectContaining({ studentId: 's-2', outstanding: 80000 }),
    );
  });
});
