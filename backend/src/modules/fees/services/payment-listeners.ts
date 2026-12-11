import { Injectable } from '@nestjs/common';
import type { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';

/** A receipt was issued against these invoices, or cancelled. */
export interface PaymentChange {
  kind: 'paid' | 'cancelled';
  invoiceIds: string[];
  receiptId: string;
  receiptNumber: string;
  at: Date;
}

export type PaymentListener = (
  change: PaymentChange,
  ds: TenantDataSourceProxy,
) => Promise<void>;

/**
 * Lets other modules react to money landing on (or leaving) an invoice in
 * the same transaction as the receipt, without the fees module knowing
 * them (e.g. an olympiad registration marked paid). Listeners get the
 * request's tenant connection; they run for counter and online payments
 * alike, and an error rolls the payment back.
 */
@Injectable()
export class PaymentListeners {
  private readonly listeners: PaymentListener[] = [];

  add(listener: PaymentListener): void {
    this.listeners.push(listener);
  }

  async emit(change: PaymentChange, ds: TenantDataSourceProxy): Promise<void> {
    if (!change.invoiceIds.length) return;
    for (const listener of this.listeners) await listener(change, ds);
  }
}
