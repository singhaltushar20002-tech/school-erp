import { Inject, Injectable } from '@nestjs/common';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { BaseTenantRepository } from '~/tenancy/base-tenant.repository';
import { PaymentOrder } from '../entities/payment-order.entity';

@Injectable()
export class PaymentOrderRepository extends BaseTenantRepository<PaymentOrder> {
  constructor(@Inject(TENANT_DATASOURCE) ds: TenantDataSourceProxy) {
    super(ds, PaymentOrder, 'PaymentOrder');
  }

  /** The order, row-locked for the rest of the transaction. */
  lock(id: string): Promise<PaymentOrder | null> {
    return this.repo
      .createQueryBuilder('o')
      .where('o.orgId = :orgId AND o.id = :id', { orgId: this.orgId, id })
      .setLock('pessimistic_write')
      .getOne();
  }

  async patch(id: string, patch: Partial<PaymentOrder>): Promise<void> {
    await this.repo.update({ id }, patch);
  }
}
