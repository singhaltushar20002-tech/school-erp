import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Brackets, In } from 'typeorm';
import { Paginated } from '~/common/dto/paginated.dto';
import { RequestContext } from '~/shared/request-context/request-context.service';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { AcademicYearService } from '~/modules/academic-years/academic-year.service';
import { AUDIT_ACTIONS } from '~/modules/audit/audit-actions';
import { AuditService } from '~/modules/audit/services/audit.service';
import { DOMAIN_EVENTS } from '~/modules/domain-events/domain-events';
import { DomainEventService } from '~/modules/domain-events/domain-event.service';
import { EnrollmentService } from '~/modules/enrollments/services/enrollment.service';
import { LedgerAccount, LedgerDirection } from '~/modules/fees/enums/fee.enum';
import { LedgerService } from '~/modules/fees/services/ledger.service';
import { SettingsService } from '~/modules/settings/services/settings.service';
import { StudentService } from '~/modules/students/services/student.service';
import {
  CanteenItemDto,
  CashTopupDto,
  FilterWalletDto,
  SaleDto,
  UpdateCanteenItemDto,
  WalletRefundDto,
  WalletRulesDto,
} from '../dto/canteen.dto';
import {
  CanteenItem,
  Wallet,
  WalletStatus,
  WalletTransaction,
  WalletTransactionKind,
} from '../entities/canteen.entity';
import {
  CanteenItemRepository,
  WalletRepository,
  WalletTransactionRepository,
} from '../repositories/canteen.repositories';

/** A wallet as the counter, the office and parents see it. */
export interface WalletView {
  studentId: string;
  studentName: string;
  admissionNumber: string;
  className: string | null;
  sectionName: string | null;
  balance: number;
  dailyLimit: number | null;
  spentToday: number;
  /** What the child may still spend today (balance and limit). */
  canSpend: number;
  status: WalletStatus;
  low: boolean;
}

/**
 * Canteen wallets (Phase 3 of doc/online-payments.md). Every balance change
 * row-locks the wallet, writes a `wallet_transactions` row with the
 * balance after, and records a domain event so the family is told.
 * Purchases never take the balance below zero or past the daily limit.
 * Money that actually moves (top-ups, refunds) also goes to the ledger.
 */
@Injectable()
export class WalletService {
  constructor(
    private readonly wallets: WalletRepository,
    private readonly transactions: WalletTransactionRepository,
    private readonly items: CanteenItemRepository,
    private readonly students: StudentService,
    private readonly enrollments: EnrollmentService,
    private readonly academicYears: AcademicYearService,
    private readonly ledger: LedgerService,
    private readonly settings: SettingsService,
    private readonly events: DomainEventService,
    private readonly audit: AuditService,
    private readonly context: RequestContext,
    @Inject(TENANT_DATASOURCE) private readonly ds: TenantDataSourceProxy,
  ) {}

  // --- Menu ------------------------------------------------------------------

  menu(all = false): Promise<CanteenItem[]> {
    return this.items.find({
      where: all ? {} : { isActive: true },
      order: { sortOrder: 'ASC', name: 'ASC' },
    });
  }

  createItem(dto: CanteenItemDto): Promise<CanteenItem> {
    return this.items.saveNew({
      name: dto.name.trim(),
      price: dto.price,
      isActive: dto.isActive ?? true,
      sortOrder: dto.sortOrder ?? 0,
    });
  }

  async updateItem(id: string, dto: UpdateCanteenItemDto) {
    await this.item(id);
    await this.items.patch(id, {
      ...(dto.name !== undefined && { name: dto.name.trim() }),
      ...(dto.price !== undefined && { price: dto.price }),
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      ...(dto.sortOrder !== undefined && { sortOrder: dto.sortOrder }),
    });
    return this.item(id);
  }

  async removeItem(id: string): Promise<void> {
    await this.items.deleteById((await this.item(id)).id);
  }

  // --- Reading ---------------------------------------------------------------

  /** The counter's lookup: an admission number typed or scanned. */
  async findByCode(code: string): Promise<WalletView> {
    const student = await this.students.findByAdmissionNumber(code.trim());
    if (!student) {
      throw new NotFoundException({
        message: 'No student with that admission number',
        code: 'STUDENT_NOT_FOUND',
      });
    }
    return this.view(student.id);
  }

  /** One student's wallet (created empty on first look). */
  async view(studentId: string): Promise<WalletView> {
    await this.wallets.ensure(studentId);
    const wallet = (await this.wallets.findOne({ where: { studentId } }))!;
    return (await this.views([wallet]))[0];
  }

  async statement(studentId: string, limit = 50) {
    const wallet = await this.view(studentId);
    const rows = await this.transactions.find({
      where: { studentId },
      order: { createdAt: 'DESC' },
      take: limit,
    });
    const reversed = new Set(
      rows.filter((r) => r.reversesId).map((r) => r.reversesId),
    );
    return {
      wallet,
      transactions: rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        amount: r.amount,
        balanceAfter: r.balanceAfter,
        description: r.description,
        channel: r.channel,
        createdAt: r.createdAt,
        businessDate: r.businessDate,
        reversed: reversed.has(r.id),
      })),
    };
  }

  /** Staff: wallets with balances, optionally only the low ones. */
  async findAll(filter: FilterWalletDto) {
    const { walletLowBalance } = await this.settings.getSection('fees');
    const qb = this.wallets
      .qbWithStudent('w', 's')
      .orderBy('s.firstName', 'ASC')
      .addOrderBy('s.lastName', 'ASC');
    if (filter.q?.trim()) {
      const q = `%${filter.q.trim()}%`;
      qb.andWhere(
        new Brackets((b) =>
          b
            .where('s.admissionNumber ILIKE :q', { q })
            .orWhere("s.firstName || ' ' || s.lastName ILIKE :q", { q }),
        ),
      );
    }
    if (filter.low) {
      qb.andWhere('w.balance <= :low', { low: walletLowBalance });
    }
    const page = filter.page ?? 1;
    const limit = filter.limit ?? 20;
    // offset/limit, not skip/take: one wallet per student, and skip/take
    // can't order by the joined (unselected) student name.
    const [rows, total] = await qb
      .offset((page - 1) * limit)
      .limit(limit)
      .getManyAndCount();
    return new Paginated(await this.views(rows), total, { page, limit });
  }

  /** The counter's day: sales, undone sales, top-ups, refunds. */
  async today() {
    const date = await this.settings.today();
    const totals = await this.transactions.dayTotals(date);
    const of = (k: WalletTransactionKind) =>
      totals.find((t) => t.kind === k) ?? { sum: 0, n: 0 };
    const sales = of(WalletTransactionKind.PURCHASE);
    const reversals = of(WalletTransactionKind.REVERSAL);
    return {
      date,
      sales: -sales.sum - reversals.sum,
      saleCount: sales.n - reversals.n,
      topups: of(WalletTransactionKind.TOPUP).sum,
      topupCount: of(WalletTransactionKind.TOPUP).n,
      refunds: -of(WalletTransactionKind.REFUND).sum,
    };
  }

  // --- Counter -----------------------------------------------------------------

  /** Charges the student's wallet for what they took. */
  sell(dto: SaleDto) {
    return this.ds.runInTransaction(async () => {
      const menu = new Map(
        (
          await this.items.find({
            where: {
              id: In(
                dto.lines.map((l) => l.itemId).filter((x): x is string => !!x),
              ),
            },
          })
        ).map((i) => [i.id, i]),
      );
      const lines = dto.lines.map((l) => {
        if (!l.itemId)
          return { name: l.name!.trim(), price: l.price!, qty: l.quantity };
        const item = menu.get(l.itemId);
        if (!item || !item.isActive) {
          throw new BadRequestException({
            message: 'That item is not on the menu',
            code: 'CANTEEN_ITEM_UNKNOWN',
          });
        }
        return { name: item.name, price: item.price, qty: l.quantity };
      });
      const total = lines.reduce((n, l) => n + l.price * l.qty, 0);
      const description = lines
        .map((l) => (l.qty > 1 ? `${l.name} × ${l.qty}` : l.name))
        .join(', ')
        .slice(0, 300);

      const wallet = await this.lock(dto.studentId);
      if (wallet.status === WalletStatus.FROZEN) {
        throw new ConflictException({
          message: 'This wallet is frozen',
          code: 'WALLET_FROZEN',
        });
      }
      if (total > wallet.balance) {
        throw new ConflictException({
          message: 'Not enough balance',
          code: 'WALLET_INSUFFICIENT',
        });
      }
      const date = await this.settings.today();
      if (wallet.dailyLimit !== null) {
        const spent = await this.transactions.spentOn(wallet.id, date);
        if (spent + total > wallet.dailyLimit) {
          throw new ConflictException({
            message: "Over today's spending limit",
            code: 'WALLET_DAILY_LIMIT',
          });
        }
      }
      const balance = wallet.balance - total;
      const tx = await this.write(wallet, {
        kind: WalletTransactionKind.PURCHASE,
        amount: -total,
        balanceAfter: balance,
        description,
        businessDate: date,
      });
      await this.events.record(DOMAIN_EVENTS.WALLET_PURCHASE, {
        studentId: wallet.studentId,
        amount: total,
        balance,
        items: description,
      });
      await this.maybeLowAlert(wallet, balance);
      return {
        transactionId: tx.id,
        total,
        wallet: await this.view(dto.studentId),
      };
    });
  }

  /**
   * Undoes a purchase (wrong item, not served). The counter may undo
   * today's sales; older ones need `canteen:manage`.
   */
  reverse(transactionId: string, canManage: boolean) {
    return this.ds.runInTransaction(async () => {
      const sale = await this.transactions.findById(transactionId);
      if (!sale || sale.kind !== WalletTransactionKind.PURCHASE) {
        throw new NotFoundException(`Sale "${transactionId}" not found`);
      }
      const date = await this.settings.today();
      if (sale.businessDate !== date && !canManage) {
        throw new ForbiddenException({
          message: "Only today's sales can be undone at the counter",
          code: 'CANTEEN_REVERSE_OLD',
        });
      }
      const wallet = await this.lock(sale.studentId);
      const already = await this.transactions.count({
        where: { reversesId: sale.id },
      });
      if (already) {
        throw new ConflictException({
          message: 'This sale was already undone',
          code: 'CANTEEN_ALREADY_REVERSED',
        });
      }
      const balance = wallet.balance - sale.amount;
      await this.write(wallet, {
        kind: WalletTransactionKind.REVERSAL,
        amount: -sale.amount,
        balanceAfter: balance,
        description: `Undone: ${sale.description}`.slice(0, 300),
        reversesId: sale.id,
        // Counts against the day of the sale, so the daily limit frees up.
        businessDate: sale.businessDate,
      });
      await this.audit.record({
        action: AUDIT_ACTIONS.CANTEEN_SALE_REVERSED,
        entityType: 'wallet_transaction',
        entityId: sale.id,
        after: { amount: -sale.amount, description: sale.description },
      });
      return this.view(sale.studentId);
    });
  }

  // --- Money in and out ---------------------------------------------------------

  /** Cash or UPI taken at the office. */
  topupAtOffice(dto: CashTopupDto) {
    return this.ds.runInTransaction(() =>
      this.credit(
        dto.studentId,
        dto.amount,
        dto.channel,
        dto.reference ?? null,
      ),
    );
  }

  /** A paid online top-up (called by online payments, inside its transaction). */
  creditOnline(studentId: string, amount: number, reference: string) {
    return this.credit(studentId, amount, 'online', reference);
  }

  /**
   * Takes an online top-up back off the wallet after the gateway has
   * refunded it. The money leaves the bank, not the cash drawer.
   */
  debitOnline(studentId: string, amount: number, reason: string) {
    return this.ds.runInTransaction(async () => {
      const wallet = await this.lock(studentId);
      if (amount > wallet.balance) {
        throw new ConflictException({
          message: 'The wallet no longer holds this top-up',
          code: 'WALLET_INSUFFICIENT',
        });
      }
      const date = await this.settings.today();
      const balance = wallet.balance - amount;
      const tx = await this.write(wallet, {
        kind: WalletTransactionKind.REFUND,
        amount: -amount,
        balanceAfter: balance,
        description: `Online refund: ${reason}`.slice(0, 300),
        channel: 'online',
        businessDate: date,
      });
      await this.ledger.record({
        date,
        direction: LedgerDirection.EXPENSE,
        account: LedgerAccount.BANK,
        amount,
        sourceType: 'wallet_refund',
        sourceId: tx.id,
        description: `Online canteen refund: ${reason}`.slice(0, 200),
      });
      await this.audit.record({
        action: AUDIT_ACTIONS.WALLET_REFUND,
        entityType: 'wallet',
        entityId: wallet.id,
        before: { balance: wallet.balance },
        after: { balance, reason, channel: 'online' },
      });
      return this.view(studentId);
    });
  }

  /** Money back to the family, in cash at the office. */
  refund(dto: WalletRefundDto) {
    return this.ds.runInTransaction(async () => {
      const wallet = await this.lock(dto.studentId);
      if (dto.amount > wallet.balance) {
        throw new ConflictException({
          message: 'More than the balance',
          code: 'WALLET_INSUFFICIENT',
        });
      }
      const date = await this.settings.today();
      const balance = wallet.balance - dto.amount;
      const tx = await this.write(wallet, {
        kind: WalletTransactionKind.REFUND,
        amount: -dto.amount,
        balanceAfter: balance,
        description: `Refund: ${dto.reason}`.slice(0, 300),
        channel: 'cash',
        businessDate: date,
      });
      await this.ledger.record({
        date,
        direction: LedgerDirection.EXPENSE,
        account: LedgerAccount.CASH,
        amount: dto.amount,
        sourceType: 'wallet_refund',
        sourceId: tx.id,
        description: `Canteen refund: ${dto.reason}`.slice(0, 200),
      });
      await this.audit.record({
        action: AUDIT_ACTIONS.WALLET_REFUND,
        entityType: 'wallet',
        entityId: wallet.id,
        before: { balance: wallet.balance },
        after: { balance, reason: dto.reason },
      });
      return this.view(dto.studentId);
    });
  }

  /** Daily limit and freeze, by a parent or the school. */
  setRules(studentId: string, dto: WalletRulesDto) {
    return this.ds.runInTransaction(async () => {
      const wallet = await this.lock(studentId);
      const patch: Partial<Wallet> = {};
      if (dto.dailyLimit !== undefined) patch.dailyLimit = dto.dailyLimit;
      if (dto.status !== undefined) patch.status = dto.status;
      await this.wallets.patch(wallet.id, patch);
      await this.audit.record({
        action: AUDIT_ACTIONS.WALLET_RULES_CHANGED,
        entityType: 'wallet',
        entityId: wallet.id,
        before: { dailyLimit: wallet.dailyLimit, status: wallet.status },
        after: patch,
      });
      return this.view(studentId);
    });
  }

  // --- Helpers -----------------------------------------------------------------

  private async credit(
    studentId: string,
    amount: number,
    channel: string,
    reference: string | null,
  ): Promise<WalletView> {
    const wallet = await this.lock(studentId);
    const date = await this.settings.today();
    const balance = wallet.balance + amount;
    const tx = await this.write(wallet, {
      kind: WalletTransactionKind.TOPUP,
      amount,
      balanceAfter: balance,
      description: `Top-up (${channel})`,
      channel,
      reference: reference?.slice(0, 100) ?? null,
      businessDate: date,
    });
    // A fresh top-up re-arms the low-balance alert.
    if (wallet.lowAlertAt) {
      await this.wallets.patch(wallet.id, { lowAlertAt: null });
    }
    await this.ledger.record({
      date,
      direction: LedgerDirection.INCOME,
      account: channel === 'cash' ? LedgerAccount.CASH : LedgerAccount.BANK,
      amount,
      sourceType: 'wallet_topup',
      sourceId: tx.id,
      description: 'Canteen top-up',
    });
    await this.audit.record({
      action: AUDIT_ACTIONS.WALLET_TOPUP,
      entityType: 'wallet',
      entityId: wallet.id,
      after: { amount, channel, balance },
    });
    await this.events.record(DOMAIN_EVENTS.WALLET_TOPUP, {
      studentId,
      amount,
      balance,
      channel,
    });
    return this.view(studentId);
  }

  private async write(
    wallet: Wallet,
    tx: Pick<
      WalletTransaction,
      'kind' | 'amount' | 'balanceAfter' | 'description' | 'businessDate'
    > &
      Partial<Pick<WalletTransaction, 'channel' | 'reference' | 'reversesId'>>,
  ): Promise<WalletTransaction> {
    const saved = await this.transactions.saveNew({
      walletId: wallet.id,
      studentId: wallet.studentId,
      channel: null,
      reference: null,
      reversesId: null,
      createdBy: this.context.current().userId,
      ...tx,
    });
    await this.wallets.patch(wallet.id, { balance: tx.balanceAfter });
    wallet.balance = tx.balanceAfter;
    return saved;
  }

  private async maybeLowAlert(wallet: Wallet, balance: number) {
    const { walletLowBalance } = await this.settings.getSection('fees');
    if (!walletLowBalance || balance > walletLowBalance || wallet.lowAlertAt) {
      return;
    }
    await this.wallets.patch(wallet.id, { lowAlertAt: new Date() });
    await this.events.record(DOMAIN_EVENTS.WALLET_LOW, {
      studentId: wallet.studentId,
      balance,
    });
  }

  private async lock(studentId: string): Promise<Wallet> {
    await this.students.findById(studentId);
    await this.wallets.ensure(studentId);
    return (await this.wallets.lockForStudent(studentId))!;
  }

  private async item(id: string): Promise<CanteenItem> {
    const item = await this.items.findById(id);
    if (!item) throw new NotFoundException(`Item "${id}" not found`);
    return item;
  }

  private async views(wallets: Wallet[]): Promise<WalletView[]> {
    if (!wallets.length) return [];
    const date = await this.settings.today();
    const { walletLowBalance } = await this.settings.getSection('fees');
    const students = new Map(
      (await this.students.findManyByIds(wallets.map((w) => w.studentId))).map(
        (s) => [s.id, s],
      ),
    );
    const year = await this.academicYears.findCurrent();
    const out: WalletView[] = [];
    for (const w of wallets) {
      const s = students.get(w.studentId);
      const enrollment = year
        ? await this.enrollments.findForStudentYear(w.studentId, year.id)
        : null;
      const placed = enrollment
        ? (await this.enrollments.findByIds([enrollment.id]))[0]
        : undefined;
      const spentToday = await this.transactions.spentOn(w.id, date);
      const leftToday =
        w.dailyLimit === null ? w.balance : w.dailyLimit - spentToday;
      out.push({
        studentId: w.studentId,
        studentName: s?.fullName ?? '',
        admissionNumber: s?.admissionNumber ?? '',
        className: placed?.schoolClass?.name ?? null,
        sectionName: placed?.section?.name ?? null,
        balance: w.balance,
        dailyLimit: w.dailyLimit,
        spentToday,
        canSpend:
          w.status === WalletStatus.FROZEN
            ? 0
            : Math.max(0, Math.min(w.balance, leftToday)),
        status: w.status,
        low: walletLowBalance > 0 && w.balance <= walletLowBalance,
      });
    }
    return out;
  }
}
