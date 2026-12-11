import { Injectable, OnModuleInit } from '@nestjs/common';
import { In } from 'typeorm';
import type { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { Invoice } from '~/modules/fees/entities/invoice.entity';
import { InvoiceStatus } from '~/modules/fees/enums/fee.enum';
import {
  PaymentListeners,
  type PaymentChange,
} from '~/modules/fees/services/payment-listeners';
import { invoiceOutstanding } from '~/modules/fees/services/invoice-totals.service';
import {
  OlympiadRegistration,
  OlympiadRegistrationStatus,
} from '../entities/olympiad.entity';

/**
 * Marks olympiad registrations paid, with the receipt, the moment their
 * fee bill is settled (online or at the counter), in the payment's own
 * transaction; a cancelled receipt that reopens the bill clears it.
 */
@Injectable()
export class OlympiadPaymentListener implements OnModuleInit {
  constructor(private readonly payments: PaymentListeners) {}

  onModuleInit(): void {
    this.payments.add((change, ds) => this.apply(change, ds));
  }

  async apply(change: PaymentChange, ds: TenantDataSourceProxy) {
    const repo = ds.getRepository(OlympiadRegistration);
    const regs = await repo.find({
      where: {
        orgId: ds.orgId,
        invoiceId: In(change.invoiceIds),
        status: OlympiadRegistrationStatus.REGISTERED,
      },
    });
    if (!regs.length) return;
    const invoices = new Map(
      (
        await ds.getRepository(Invoice).find({
          where: {
            orgId: ds.orgId,
            id: In(regs.map((r) => r.invoiceId!)),
          },
        })
      ).map((i) => [i.id, i]),
    );
    for (const r of regs) {
      const invoice = invoices.get(r.invoiceId!);
      const settled =
        !!invoice &&
        invoice.status !== InvoiceStatus.CANCELLED &&
        invoiceOutstanding(invoice) <= 0;
      if (settled && change.kind === 'paid' && !r.paidAt) {
        await repo.update(
          { id: r.id, orgId: ds.orgId },
          {
            paidAt: change.at,
            receiptId: change.receiptId,
            receiptNumber: change.receiptNumber,
          },
        );
      } else if (!settled && r.paidAt) {
        await repo.update(
          { id: r.id, orgId: ds.orgId },
          { paidAt: null, receiptId: null, receiptNumber: null },
        );
      }
    }
  }
}
