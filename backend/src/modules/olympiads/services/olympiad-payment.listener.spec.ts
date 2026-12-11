import { Invoice } from '~/modules/fees/entities/invoice.entity';
import { InvoiceStatus } from '~/modules/fees/enums/fee.enum';
import { PaymentListeners } from '~/modules/fees/services/payment-listeners';
import type { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import {
  OlympiadRegistration,
  OlympiadRegistrationStatus,
} from '../entities/olympiad.entity';
import { OlympiadPaymentListener } from './olympiad-payment.listener';

function setup(outstanding: number, paidAt: Date | null = null) {
  const reg = {
    id: 'r-1',
    invoiceId: 'inv-1',
    status: OlympiadRegistrationStatus.REGISTERED,
    paidAt,
  } as OlympiadRegistration;
  const invoice = {
    id: 'inv-1',
    status: outstanding > 0 ? InvoiceStatus.OPEN : InvoiceStatus.PAID,
    netTotal: 125_00,
    adjustedTotal: 0,
    allocatedTotal: 125_00 - outstanding,
    refundedTotal: 0,
  };
  const update = jest.fn(() => Promise.resolve());
  const ds = {
    orgId: 'org',
    getRepository: (e: unknown) =>
      e === Invoice
        ? { find: () => Promise.resolve([invoice]) }
        : { find: () => Promise.resolve([reg]), update },
  } as unknown as TenantDataSourceProxy;
  const hub = new PaymentListeners();
  new OlympiadPaymentListener(hub).onModuleInit();
  return { hub, ds, update };
}

const change = (kind: 'paid' | 'cancelled') => ({
  kind,
  invoiceIds: ['inv-1'],
  receiptId: 'rc-1',
  receiptNumber: 'RCPT-0042',
  at: new Date('2026-12-11T10:00:00Z'),
});

describe('OlympiadPaymentListener', () => {
  it('records the receipt once the fee bill is settled', async () => {
    const { hub, ds, update } = setup(0);
    await hub.emit(change('paid'), ds);
    expect(update).toHaveBeenCalledWith(
      { id: 'r-1', orgId: 'org' },
      {
        paidAt: new Date('2026-12-11T10:00:00Z'),
        receiptId: 'rc-1',
        receiptNumber: 'RCPT-0042',
      },
    );
  });

  it('leaves a part-paid registration unpaid', async () => {
    const { hub, ds, update } = setup(25_00);
    await hub.emit(change('paid'), ds);
    expect(update).not.toHaveBeenCalled();
  });

  it('clears it when the receipt is cancelled and the bill reopens', async () => {
    const { hub, ds, update } = setup(125_00, new Date());
    await hub.emit(change('cancelled'), ds);
    expect(update).toHaveBeenCalledWith(
      { id: 'r-1', orgId: 'org' },
      { paidAt: null, receiptId: null, receiptNumber: null },
    );
  });
});
