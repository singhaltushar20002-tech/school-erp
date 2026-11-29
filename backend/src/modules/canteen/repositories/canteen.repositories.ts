import { Inject, Injectable } from '@nestjs/common';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import {
  CanteenItem,
  Wallet,
  WalletTransaction,
  WalletTransactionKind,
} from '../entities/canteen.entity';

@Injectable()
export class WalletRepository extends BaseTenantRepository<Wallet> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, Wallet, 'Wallet');
  }

  /** The student's wallet, row-locked for the rest of the transaction. */
  lockForStudent(studentId: string): Promise<Wallet | null> {
    return this.repo
      .createQueryBuilder('w')
      .where('w.orgId = :orgId AND w.studentId = :studentId', {
        orgId: this.orgId,
        studentId,
      })
      .setLock('pessimistic_write')
      .getOne();
  }

  /** Creates the wallet if missing (a concurrent insert is ignored). */
  async ensure(studentId: string): Promise<void> {
    await this.repo
      .createQueryBuilder()
      .insert()
      .values({ orgId: this.orgId, studentId, balance: 0 })
      .orIgnore()
      .execute();
  }

  async patch(id: string, patch: Partial<Wallet>): Promise<void> {
    await this.repo.update({ id }, patch);
  }

  /** Wallets joined to their student, pinned to the org. */
  qbWithStudent(alias: string, studentAlias: string) {
    return this.repo
      .createQueryBuilder(alias)
      .innerJoin(`${alias}.student`, studentAlias)
      .where(`${alias}.orgId = :orgId`, { orgId: this.orgId })
      .andWhere(`${studentAlias}.deletedAt IS NULL`);
  }
}

@Injectable()
export class WalletTransactionRepository extends BaseTenantRepository<WalletTransaction> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, WalletTransaction, 'WalletTransaction');
  }

  /** Spent (net of reversals) by a wallet on one school day, positive. */
  async spentOn(walletId: string, date: string): Promise<number> {
    const row = await this.repo
      .createQueryBuilder('t')
      .select('COALESCE(SUM(t.amount), 0)', 'sum')
      .where('t.orgId = :orgId AND t.walletId = :walletId', {
        orgId: this.orgId,
        walletId,
      })
      .andWhere('t.businessDate = :date', { date })
      .andWhere('t.kind IN (:...kinds)', {
        kinds: [WalletTransactionKind.PURCHASE, WalletTransactionKind.REVERSAL],
      })
      .getRawOne<{ sum: string }>();
    return -Number(row?.sum ?? 0);
  }

  /** Totals per kind for one school day (counter report). */
  async dayTotals(
    date: string,
  ): Promise<{ kind: WalletTransactionKind; sum: number; n: number }[]> {
    const rows = await this.repo
      .createQueryBuilder('t')
      .select('t.kind', 'kind')
      .addSelect('SUM(t.amount)', 'sum')
      .addSelect('COUNT(*)::int', 'n')
      .where('t.orgId = :orgId AND t.businessDate = :date', {
        orgId: this.orgId,
        date,
      })
      .groupBy('t.kind')
      .getRawMany<{ kind: WalletTransactionKind; sum: string; n: number }>();
    return rows.map((r) => ({ kind: r.kind, sum: Number(r.sum), n: r.n }));
  }
}

@Injectable()
export class CanteenItemRepository extends BaseTenantRepository<CanteenItem> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, CanteenItem, 'CanteenItem');
  }

  async patch(id: string, patch: Partial<CanteenItem>): Promise<void> {
    await this.repo.update({ id }, patch);
  }
}
