import { fakeTenantDataSource } from '~/tenancy/tenant-datasource.testing';
import type { AcademicYearService } from '~/modules/academic-years/academic-year.service';
import type { AuditService } from '~/modules/audit/services/audit.service';
import type { DomainEventService } from '~/modules/domain-events/domain-event.service';
import type { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import type { LedgerService } from '~/modules/fees/services/ledger.service';
import type { SettingsService } from '~/modules/settings/services/settings.service';
import type { StudentService } from '~/modules/students/services/student.service';
import type { RequestContext } from '~/shared/request-context/request-context.service';
import {
  Wallet,
  WalletStatus,
  WalletTransaction,
  WalletTransactionKind,
} from '../entities/canteen.entity';
import type {
  CanteenItemRepository,
  WalletRepository,
  WalletTransactionRepository,
} from '../repositories/canteen.repositories';
import { WalletService } from './wallet.service';

const S = '11111111-1111-4111-8111-111111111111';
const SAMOSA = '22222222-2222-4222-8222-222222222222';

function setup(opts: { today?: string } = {}) {
  let today = opts.today ?? '2026-11-30';
  const wallet = {
    id: 'w-1',
    studentId: S,
    balance: 0,
    dailyLimit: null,
    status: WalletStatus.ACTIVE,
    lowAlertAt: null,
  } as Wallet;
  const txs: WalletTransaction[] = [];
  const wallets = {
    ensure: jest.fn(() => Promise.resolve()),
    lockForStudent: jest.fn(() => Promise.resolve(wallet)),
    findOne: jest.fn(() => Promise.resolve(wallet)),
    patch: jest.fn((_: string, p: Partial<Wallet>) => {
      Object.assign(wallet, p);
      return Promise.resolve();
    }),
  };
  const transactions = {
    saveNew: jest.fn((d: Partial<WalletTransaction>) => {
      const t = {
        ...d,
        id: `t-${txs.length + 1}`,
        createdAt: new Date(),
      } as WalletTransaction;
      txs.push(t);
      return Promise.resolve(t);
    }),
    spentOn: jest.fn((_: string, date: string) =>
      Promise.resolve(
        -txs
          .filter(
            (t) =>
              t.businessDate === date &&
              (t.kind === WalletTransactionKind.PURCHASE ||
                t.kind === WalletTransactionKind.REVERSAL),
          )
          .reduce((n, t) => n + t.amount, 0),
      ),
    ),
    findById: jest.fn((id: string) =>
      Promise.resolve(txs.find((t) => t.id === id) ?? null),
    ),
    count: jest.fn((o: { where: { reversesId: string } }) =>
      Promise.resolve(
        txs.filter((t) => t.reversesId === o.where.reversesId).length,
      ),
    ),
  };
  const items = {
    find: jest.fn(() =>
      Promise.resolve([
        { id: SAMOSA, name: 'Samosa', price: 1500, isActive: true },
      ]),
    ),
  };
  const ledger = { record: jest.fn(() => Promise.resolve()) };
  const events = {
    record: jest.fn<Promise<void>, [string, unknown]>(() => Promise.resolve()),
  };
  const service = new WalletService(
    wallets as unknown as WalletRepository,
    transactions as unknown as WalletTransactionRepository,
    items as unknown as CanteenItemRepository,
    {
      findById: () => Promise.resolve({ id: S }),
      findManyByIds: () =>
        Promise.resolve([
          { id: S, fullName: 'Ira Yadav', admissionNumber: 'A1' },
        ]),
    } as unknown as StudentService,
    {} as EnrollmentService,
    {
      findCurrent: () => Promise.resolve(null),
    } as unknown as AcademicYearService,
    ledger as unknown as LedgerService,
    {
      today: () => Promise.resolve(today),
      getSection: () => Promise.resolve({ walletLowBalance: 10000 }),
    } as unknown as SettingsService,
    events as unknown as DomainEventService,
    { record: jest.fn() } as unknown as AuditService,
    { current: () => ({ userId: 'staff-1' }) } as unknown as RequestContext,
    fakeTenantDataSource(),
  );
  return {
    service,
    wallet,
    txs,
    ledger,
    events,
    setToday: (d: string) => (today = d),
  };
}

const samosas = (quantity: number) => ({
  studentId: S,
  lines: [{ itemId: SAMOSA, quantity }],
});

describe('WalletService', () => {
  it('a top-up adds to the balance, the ledger and tells the family', async () => {
    const { service, wallet, ledger, events } = setup();
    const view = await service.topupAtOffice({
      studentId: S,
      amount: 50000,
      channel: 'cash',
    });
    expect(view.balance).toBe(50000);
    expect(wallet.balance).toBe(50000);
    expect(ledger.record).toHaveBeenCalledWith(
      expect.objectContaining({
        direction: 'income',
        account: 'cash',
        amount: 50000,
        sourceType: 'wallet_topup',
      }),
    );
    expect(events.record).toHaveBeenCalledWith(
      'wallet.topup',
      expect.objectContaining({ amount: 50000, balance: 50000 }),
    );
  });

  it('a sale charges menu prices and tells the family what was bought', async () => {
    const { service, wallet, txs, events } = setup();
    wallet.balance = 50000;
    const sale = await service.sell(samosas(2));
    expect(sale.total).toBe(3000);
    expect(wallet.balance).toBe(47000);
    expect(txs[0]).toMatchObject({
      kind: 'purchase',
      amount: -3000,
      balanceAfter: 47000,
      description: 'Samosa × 2',
    });
    expect(events.record).toHaveBeenCalledWith(
      'wallet.purchase',
      expect.objectContaining({ amount: 3000, items: 'Samosa × 2' }),
    );
  });

  it('never goes below zero', async () => {
    const { service, wallet } = setup();
    wallet.balance = 2000;
    await expect(service.sell(samosas(2))).rejects.toMatchObject({
      response: { code: 'WALLET_INSUFFICIENT' },
    });
    expect(wallet.balance).toBe(2000);
  });

  it("keeps to the parent's daily limit, and a new day starts fresh", async () => {
    const { service, wallet, setToday } = setup();
    wallet.balance = 50000;
    wallet.dailyLimit = 4000;
    await service.sell(samosas(2));
    await expect(service.sell(samosas(1))).rejects.toMatchObject({
      response: { code: 'WALLET_DAILY_LIMIT' },
    });
    setToday('2026-12-01');
    await expect(service.sell(samosas(1))).resolves.toBeDefined();
  });

  it('a frozen wallet cannot be spent', async () => {
    const { service, wallet } = setup();
    wallet.balance = 50000;
    wallet.status = WalletStatus.FROZEN;
    await expect(service.sell(samosas(1))).rejects.toMatchObject({
      response: { code: 'WALLET_FROZEN' },
    });
  });

  it('undoes a sale once; only today unless the user manages the canteen', async () => {
    const { service, wallet, setToday } = setup();
    wallet.balance = 50000;
    const { transactionId } = await service.sell(samosas(2));
    setToday('2026-12-01');
    await expect(service.reverse(transactionId, false)).rejects.toMatchObject({
      response: { code: 'CANTEEN_REVERSE_OLD' },
    });
    await service.reverse(transactionId, true);
    expect(wallet.balance).toBe(50000);
    await expect(service.reverse(transactionId, true)).rejects.toMatchObject({
      response: { code: 'CANTEEN_ALREADY_REVERSED' },
    });
  });

  it('alerts the family once when the balance runs low, again after a top-up', async () => {
    const { service, wallet, events } = setup();
    wallet.balance = 11500;
    await service.sell(samosas(1)); // 10000: at the mark
    await service.sell(samosas(1)); // 8500: already alerted
    const lows = () =>
      events.record.mock.calls.filter((c) => c[0] === 'wallet.low').length;
    expect(lows()).toBe(1);
    await service.topupAtOffice({ studentId: S, amount: 500, channel: 'cash' });
    expect(wallet.lowAlertAt).toBeNull();
    await service.sell(samosas(1));
    expect(lows()).toBe(2);
  });

  it('a refund takes money out in cash and is in the ledger', async () => {
    const { service, wallet, ledger } = setup();
    wallet.balance = 20000;
    await expect(
      service.refund({ studentId: S, amount: 30000, reason: 'Left school' }),
    ).rejects.toMatchObject({ response: { code: 'WALLET_INSUFFICIENT' } });
    await service.refund({
      studentId: S,
      amount: 20000,
      reason: 'Left school',
    });
    expect(wallet.balance).toBe(0);
    expect(ledger.record).toHaveBeenCalledWith(
      expect.objectContaining({ direction: 'expense', amount: 20000 }),
    );
  });
});
