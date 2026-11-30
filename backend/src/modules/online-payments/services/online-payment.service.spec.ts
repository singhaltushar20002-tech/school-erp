import { fakeTenantDataSource } from '~/tenancy/tenant-datasource.testing';
import { InvoiceStatus, PaymentChannel } from '~/modules/fees/enums/fee.enum';
import type { InvoiceService } from '~/modules/fees/services/invoice.service';
import type { PaymentService } from '~/modules/fees/services/payment.service';
import type { WalletService } from '~/modules/canteen/services/wallet.service';
import type { PortalAccessService } from '~/modules/portal/services/portal-access.service';
import type { SettingsService } from '~/modules/settings/services/settings.service';
import type { StudentService } from '~/modules/students/services/student.service';
import type { RequestContext } from '~/shared/request-context/request-context.service';
import {
  PaymentOrder,
  PaymentOrderStatus,
} from '../entities/payment-order.entity';
import type { GatewayRegistry } from '../gateways/gateway.registry';
import { TestGateway } from '../gateways/test.gateway';
import type { PaymentOrderRepository } from '../repositories/payment-order.repository';
import { OnlinePaymentService } from './online-payment.service';

const S1 = '11111111-1111-4111-8111-111111111111';
const S2 = '22222222-2222-4222-8222-222222222222';

/** An invoice line as the statement returns it (outstanding = net - allocated). */
const line = (id: string, net: number, allocated = 0) => ({
  id,
  net,
  adjusted: 0,
  allocated,
  refunded: 0,
  cancelled: false,
});

function setup(opts: { onlinePayments?: boolean } = {}) {
  const statements: Record<
    string,
    {
      id: string;
      number: string;
      status: InvoiceStatus;
      lines: ReturnType<typeof line>[];
    }[]
  > = {
    [S1]: [
      {
        id: 'inv-1',
        number: 'INV-1',
        status: InvoiceStatus.OPEN,
        lines: [line('l-1', 1000), line('l-2', 500)],
      },
    ],
    [S2]: [
      {
        id: 'inv-2',
        number: 'INV-2',
        status: InvoiceStatus.PARTIALLY_PAID,
        lines: [line('l-3', 2000, 500)],
      },
    ],
  };
  let saved: PaymentOrder | null = null;
  const orders = {
    saveNew: jest.fn((data: Partial<PaymentOrder>) => {
      saved = { ...data, id: 'order-1', orgId: 'org-test' } as PaymentOrder;
      return Promise.resolve(saved);
    }),
    patch: jest.fn((_id: string, patch: Partial<PaymentOrder>) => {
      Object.assign(saved!, patch);
      return Promise.resolve();
    }),
    lock: jest.fn(() => Promise.resolve(saved)),
    findById: jest.fn(() => Promise.resolve(saved)),
  };
  let n = 0;
  const payments = {
    collect: jest.fn(() => Promise.resolve({ paymentId: `pay-${++n}` })),
    receiptsForPayments: jest.fn((ids: string[]) =>
      Promise.resolve(
        new Map(ids.map((id) => [id, { id: `r-${id}`, number: `R-${id}` }])),
      ),
    ),
    receiptForPayment: jest.fn((paymentId: string) =>
      Promise.resolve({ id: `r-${paymentId}`, number: `R-${paymentId}` }),
    ),
    cancelReceipt: jest.fn(() => Promise.resolve()),
  };
  const wallets = {
    creditOnline: jest.fn(() => Promise.resolve()),
    debitOnline: jest.fn(() => Promise.resolve()),
    view: jest.fn(() => Promise.resolve({ balance: 1_000_000 })),
  };
  const gateway = new TestGateway();
  const service = new OnlinePaymentService(
    orders as unknown as PaymentOrderRepository,
    {
      active: () => gateway,
      get: (code: string) => (code === 'test' ? gateway : null),
    } as unknown as GatewayRegistry,
    {
      children: () => Promise.resolve([{ studentId: S1 }, { studentId: S2 }]),
      child: (id: string) =>
        [S1, S2].includes(id)
          ? Promise.resolve({ studentId: id, name: 'Aadhya' })
          : Promise.reject(new Error('Student not found')),
    } as unknown as PortalAccessService,
    {
      statement: (id: string) =>
        Promise.resolve({ invoices: statements[id] ?? [] }),
    } as unknown as InvoiceService,
    payments as unknown as PaymentService,
    wallets as unknown as WalletService,
    {
      findManyByIds: () => Promise.resolve([{ fullName: 'Aadhya' }]),
    } as unknown as StudentService,
    {
      getSection: (s: string) =>
        Promise.resolve(
          s === 'fees'
            ? { onlinePayments: opts.onlinePayments ?? true }
            : { currency: 'INR' },
        ),
    } as unknown as SettingsService,
    {
      current: () => ({ userId: 'parent-1' }),
    } as unknown as RequestContext,
    fakeTenantDataSource(),
  );
  return {
    service,
    orders,
    payments,
    wallets,
    gateway,
    statements,
    saved: () => saved!,
  };
}

describe('OnlinePaymentService', () => {
  it('orders what is still owed on the chosen invoices, across children', async () => {
    const { service, saved } = setup();
    const view = await service.create({
      studentIds: [S1, S2],
      invoiceIds: ['inv-1', 'inv-2'],
    });
    expect(view.amount).toBe(1000 + 500 + 1500);
    expect(view.gateway).toBe('test');
    expect(view.checkout).toMatchObject({ amount: 3000, currency: 'INR' });
    expect(saved().gatewayOrderId).toMatch(/^test_order_/);
    expect(saved().payerUserId).toBe('parent-1');
  });

  it('refuses when the school turned online payment off', async () => {
    const { service } = setup({ onlinePayments: false });
    await expect(service.options()).resolves.toEqual({
      enabled: false,
      gateway: null,
    });
    await expect(
      service.create({ studentIds: [S1], invoiceIds: ['inv-1'] }),
    ).rejects.toMatchObject({
      response: { code: 'ONLINE_PAYMENTS_OFF' },
    });
  });

  it("refuses another family's student and unknown invoices", async () => {
    const { service } = setup();
    await expect(
      service.create({
        studentIds: ['33333333-3333-4333-8333-333333333333'],
        invoiceIds: ['inv-1'],
      }),
    ).rejects.toThrow('not found');
    await expect(
      service.create({ studentIds: [S1], invoiceIds: ['inv-2'] }),
    ).rejects.toThrow('not found');
  });

  it('turns a successful checkout into one online payment per student', async () => {
    const { service, payments, saved } = setup();
    const order = await service.create({
      studentIds: [S1, S2],
      invoiceIds: ['inv-1', 'inv-2'],
    });
    const view = await service.verify(order.id, { outcome: 'success' });
    expect(view.status).toBe(PaymentOrderStatus.PAID);
    expect(payments.collect).toHaveBeenCalledTimes(2);
    expect(payments.collect).toHaveBeenCalledWith(
      expect.objectContaining({
        studentId: S1,
        channel: PaymentChannel.ONLINE,
        amount: 1500,
        allocations: [
          { invoiceLineId: 'l-1', amount: 1000 },
          { invoiceLineId: 'l-2', amount: 500 },
        ],
      }),
      { receivedBy: null },
    );
    expect(saved().paymentIds).toEqual(['pay-1', 'pay-2']);
    expect(saved().excess).toBe(0);
    expect(view.receiptIds).toEqual(['r-pay-1', 'r-pay-2']);
  });

  it('settles once, however many times the gateway says so', async () => {
    const { service, payments, saved } = setup();
    await service.create({ studentIds: [S1], invoiceIds: ['inv-1'] });
    const outcome = {
      status: 'paid' as const,
      gatewayOrderId: saved().gatewayOrderId!,
      gatewayPaymentId: 'pay_x',
      amount: 1500,
    };
    await service.settle('order-1', outcome);
    await service.settle('order-1', outcome);
    expect(payments.collect).toHaveBeenCalledTimes(1);
  });

  it('keeps what was settled at the counter meanwhile as excess to refund', async () => {
    const { service, payments, statements, saved } = setup();
    await service.create({ studentIds: [S1], invoiceIds: ['inv-1'] });
    // The office took 600 on l-1 before the gateway confirmed.
    statements[S1][0].lines[0].allocated = 600;
    await service.settle('order-1', {
      status: 'paid',
      gatewayOrderId: saved().gatewayOrderId!,
      gatewayPaymentId: 'pay_x',
      amount: 1500,
    });
    expect(payments.collect).toHaveBeenCalledWith(
      expect.objectContaining({ amount: 900 }),
      { receivedBy: null },
    );
    expect(saved().status).toBe(PaymentOrderStatus.PAID);
    expect(saved().excess).toBe(600);
  });

  it('marks a declined checkout failed, and a late capture still counts', async () => {
    const { service, payments, saved } = setup();
    const order = await service.create({
      studentIds: [S1],
      invoiceIds: ['inv-1'],
    });
    const failed = await service.verify(order.id, { outcome: 'failure' });
    expect(failed.status).toBe(PaymentOrderStatus.FAILED);
    expect(payments.collect).not.toHaveBeenCalled();
    await service.settle('order-1', {
      status: 'paid',
      gatewayOrderId: saved().gatewayOrderId!,
      gatewayPaymentId: 'pay_late',
      amount: 1500,
    });
    expect(saved().status).toBe(PaymentOrderStatus.PAID);
  });

  it('refuses a forged checkout payload', async () => {
    const { service } = setup();
    const order = await service.create({
      studentIds: [S1],
      invoiceIds: ['inv-1'],
    });
    await expect(
      service.verify(order.id, { outcome: 'free money' }),
    ).rejects.toMatchObject({ response: { code: 'PAYMENT_NOT_VERIFIED' } });
  });
  it('a canteen top-up credits the wallet with what was captured', async () => {
    const { service, wallets, payments, saved } = setup();
    const order = await service.createTopup(S1, 50000);
    expect(order.amount).toBe(50000);
    expect(saved().studentId).toBe(S1);
    expect(saved().lines).toEqual([]);
    const view = await service.verify(order.id, { outcome: 'success' });
    expect(view.status).toBe(PaymentOrderStatus.PAID);
    expect(wallets.creditOnline).toHaveBeenCalledWith(
      S1,
      50000,
      expect.stringMatching(/^test_pay_/),
    );
    expect(payments.collect).not.toHaveBeenCalled();
    // A second confirmation (webhook) doesn't credit twice.
    await service.settle(order.id, {
      status: 'paid',
      gatewayOrderId: saved().gatewayOrderId!,
      gatewayPaymentId: 'again',
      amount: 50000,
    });
    expect(wallets.creditOnline).toHaveBeenCalledTimes(1);
  });

  it('holds a mismatched capture for review and does not collect', async () => {
    const { service, payments, saved } = setup();
    await service.create({ studentIds: [S1], invoiceIds: ['inv-1'] });
    await service.settle('order-1', {
      status: 'paid',
      gatewayOrderId: saved().gatewayOrderId!,
      gatewayPaymentId: 'pay_odd',
      amount: 1400,
      currency: 'INR',
    });
    expect(saved().status).toBe(PaymentOrderStatus.NEEDS_REVIEW);
    expect(saved().capturedAmount).toBe(1400);
    expect(payments.collect).not.toHaveBeenCalled();
    await service.settle('order-1', {
      status: 'paid',
      gatewayOrderId: saved().gatewayOrderId!,
      gatewayPaymentId: 'pay_later',
      amount: 1500,
      currency: 'INR',
    });
    expect(payments.collect).not.toHaveBeenCalled();
    expect(saved().status).toBe(PaymentOrderStatus.NEEDS_REVIEW);
    expect(saved().gatewayPaymentId).toBe('pay_odd');
  });

  it('books a reviewed order only once the capture matches', async () => {
    const { service, payments, saved } = setup();
    await service.create({ studentIds: [S1], invoiceIds: ['inv-1'] });
    await service.settle('order-1', {
      status: 'paid',
      gatewayOrderId: saved().gatewayOrderId!,
      gatewayPaymentId: 'pay_odd',
      amount: 1400,
    });
    await expect(service.retry('order-1')).rejects.toMatchObject({
      response: { code: 'PAYMENT_AMOUNT_MISMATCH' },
    });
    saved().capturedAmount = 1500;
    saved().capturedCurrency = 'INR';
    await service.retry('order-1');
    expect(saved().status).toBe(PaymentOrderStatus.PAID);
    expect(payments.collect).toHaveBeenCalledTimes(1);
  });

  it('refunds a paid order at the gateway before cancelling receipts', async () => {
    const { service, payments, gateway, saved } = setup();
    const refund = jest.spyOn(gateway, 'refund');
    await service.create({ studentIds: [S1], invoiceIds: ['inv-1'] });
    await service.verify(saved().id, { outcome: 'success' });
    const view = await service.refund('order-1', 'Parent asked');
    expect(view.status).toBe(PaymentOrderStatus.REFUNDED);
    expect(refund).toHaveBeenCalledWith(
      saved().gatewayPaymentId,
      saved().amount,
    );
    expect(payments.cancelReceipt).toHaveBeenCalledWith(
      'r-pay-1',
      'Parent asked',
      { allowOnline: true },
    );
  });

  it('leaves the receipt when the gateway refuses the refund', async () => {
    const { service, payments, gateway, saved } = setup();
    jest.spyOn(gateway, 'refund').mockRejectedValue(new Error('no'));
    await service.create({ studentIds: [S1], invoiceIds: ['inv-1'] });
    await service.verify(saved().id, { outcome: 'success' });
    await expect(
      service.refund('order-1', 'Parent asked'),
    ).rejects.toMatchObject({ response: { code: 'REFUND_FAILED' } });
    expect(payments.cancelReceipt).not.toHaveBeenCalled();
    expect(saved().status).toBe(PaymentOrderStatus.PAID);
  });
});
