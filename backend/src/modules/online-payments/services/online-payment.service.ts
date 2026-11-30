import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { MoreThan } from 'typeorm';
import { RequestContext } from '~/shared/request-context/request-context.service';
import { TENANT_DATASOURCE } from '~/tenancy/tenancy.constants';
import { TenantDataSourceProxy } from '~/tenancy/tenant-datasource.proxy';
import { lineOutstanding } from '~/modules/fees/domain/fee-math';
import { InvoiceStatus, PaymentChannel } from '~/modules/fees/enums/fee.enum';
import { InvoiceService } from '~/modules/fees/services/invoice.service';
import { PaymentService } from '~/modules/fees/services/payment.service';
import { WalletService } from '~/modules/canteen/services/wallet.service';
import { PortalAccessService } from '~/modules/portal/services/portal-access.service';
import { SettingsService } from '~/modules/settings/services/settings.service';
import { StudentService } from '~/modules/students/services/student.service';
import {
  CreatePaymentOrderDto,
  FilterPaymentOrderDto,
} from '../dto/payment-order.dto';
import {
  PaymentOrder,
  PaymentOrderLine,
  PaymentOrderPurpose,
  PaymentOrderStatus,
} from '../entities/payment-order.entity';
import { GatewayRegistry } from '../gateways/gateway.registry';
import {
  GatewayOutcome,
  GatewayVerificationError,
  PaymentGateway,
} from '../gateways/payment-gateway';
import { PaymentOrderRepository } from '../repositories/payment-order.repository';

const PAYABLE = [InvoiceStatus.OPEN, InvoiceStatus.PARTIALLY_PAID];

/** What the portal sees of an order. */
export interface PaymentOrderView {
  id: string;
  status: PaymentOrderStatus;
  amount: number;
  currency: string;
  gateway: string;
  checkout: Record<string, unknown> | null;
  receiptIds: string[];
  excess: number;
  failureReason: string | null;
}

/**
 * Online payments (Phase 1: fees). A parent picks open invoices of their
 * children, we create an order at the gateway, the parent pays there, and
 * `settle` turns the gateway's word into ordinary payments and receipts
 * through `PaymentService.collect` (channel `online`), so ledger, audit and
 * the "payment received" notification work exactly as at the counter.
 */
@Injectable()
export class OnlinePaymentService {
  private readonly logger = new Logger(OnlinePaymentService.name);

  constructor(
    private readonly orders: PaymentOrderRepository,
    private readonly gateways: GatewayRegistry,
    private readonly access: PortalAccessService,
    private readonly invoices: InvoiceService,
    private readonly payments: PaymentService,
    private readonly wallets: WalletService,
    private readonly students: StudentService,
    private readonly settings: SettingsService,
    private readonly context: RequestContext,
    @Inject(TENANT_DATASOURCE) private readonly ds: TenantDataSourceProxy,
  ) {}

  /** Whether parents of this school can pay online right now. */
  async options(): Promise<{ enabled: boolean; gateway: string | null }> {
    const gateway = await this.gatewayForSchool();
    return { enabled: !!gateway, gateway: gateway?.code ?? null };
  }

  private async gatewayForSchool(): Promise<PaymentGateway | null> {
    const { onlinePayments } = await this.settings.getSection('fees');
    return onlinePayments ? this.gateways.active() : null;
  }

  /** Starts paying the chosen invoices (each in full) of the user's children. */
  async create(dto: CreatePaymentOrderDto): Promise<PaymentOrderView> {
    const gateway = await this.gatewayForSchool();
    if (!gateway) {
      throw new ServiceUnavailableException({
        message: 'Online payment is not available at this school',
        code: 'ONLINE_PAYMENTS_OFF',
      });
    }
    const children = new Set(
      (await this.access.children()).map((c) => c.studentId),
    );
    const wanted = new Set(dto.invoiceIds);
    const lines: PaymentOrderLine[] = [];
    const studentIds = [...new Set(dto.studentIds)];
    for (const studentId of studentIds) {
      if (!children.has(studentId)) {
        throw new NotFoundException(`Student "${studentId}" not found`);
      }
      const { invoices } = await this.invoices.statement(studentId);
      for (const invoice of invoices) {
        if (!wanted.delete(invoice.id)) continue;
        if (!PAYABLE.includes(invoice.status)) {
          throw new ConflictException({
            message: `Invoice ${invoice.number} has nothing to pay`,
            code: 'INVOICE_NOT_PAYABLE',
          });
        }
        for (const line of invoice.lines ?? []) {
          if (line.cancelled || lineOutstanding(line) <= 0) continue;
          lines.push({
            studentId,
            invoiceId: invoice.id,
            invoiceLineId: line.id,
            amount: lineOutstanding(line),
          });
        }
      }
    }
    if (wanted.size) {
      throw new NotFoundException(`Invoice "${[...wanted][0]}" not found`);
    }
    const amount = lines.reduce((n, l) => n + l.amount, 0);
    if (amount <= 0) {
      throw new BadRequestException({
        message: 'Nothing is due on these invoices',
        code: 'NOTHING_DUE',
      });
    }

    const { currency } = await this.settings.getSection('locale');
    const userId = this.context.current().userId;
    if (!userId) throw new BadRequestException('Sign in to pay');
    const order = await this.orders.saveNew({
      purpose: PaymentOrderPurpose.FEES,
      status: PaymentOrderStatus.CREATED,
      amount,
      currency,
      gateway: gateway.code,
      gatewayOrderId: null,
      gatewayPaymentId: null,
      payerUserId: userId,
      lines,
      studentId: null,
      paymentIds: [],
      excess: 0,
      failureReason: null,
      paidAt: null,
      capturedAmount: null,
      capturedCurrency: null,
    });
    const names = (await this.students.findManyByIds(studentIds))
      .map((s) => s.fullName)
      .join(', ');
    const created = await gateway.createOrder({
      orderId: order.id,
      orgId: order.orgId,
      amount,
      currency,
      description: `School fees: ${names}`,
      customer: { name: null, email: null, phone: null },
    });
    await this.orders.patch(order.id, {
      gatewayOrderId: created.gatewayOrderId,
    });
    order.gatewayOrderId = created.gatewayOrderId;
    return this.view(order, created.checkout);
  }

  /** Canteen credit for one of the user's children. */
  async createTopup(
    studentId: string,
    amount: number,
  ): Promise<PaymentOrderView> {
    const gateway = await this.gatewayForSchool();
    if (!gateway) {
      throw new ServiceUnavailableException({
        message: 'Online payment is not available at this school',
        code: 'ONLINE_PAYMENTS_OFF',
      });
    }
    const child = await this.access.child(studentId);
    const { currency } = await this.settings.getSection('locale');
    const userId = this.context.current().userId;
    if (!userId) throw new BadRequestException('Sign in to pay');
    const order = await this.orders.saveNew({
      purpose: PaymentOrderPurpose.WALLET_TOPUP,
      status: PaymentOrderStatus.CREATED,
      amount,
      currency,
      gateway: gateway.code,
      gatewayOrderId: null,
      gatewayPaymentId: null,
      payerUserId: userId,
      lines: [],
      studentId,
      paymentIds: [],
      excess: 0,
      failureReason: null,
      paidAt: null,
      capturedAmount: null,
      capturedCurrency: null,
    });
    const created = await gateway.createOrder({
      orderId: order.id,
      orgId: order.orgId,
      amount,
      currency,
      description: `Canteen top-up: ${child.name}`,
      customer: { name: null, email: null, phone: null },
    });
    await this.orders.patch(order.id, {
      gatewayOrderId: created.gatewayOrderId,
    });
    order.gatewayOrderId = created.gatewayOrderId;
    return this.view(order, created.checkout);
  }

  /** One of the user's own orders (to poll after checkout). */
  async findMine(id: string): Promise<PaymentOrderView> {
    const order = await this.orders.findById(id);
    if (!order || order.payerUserId !== this.context.current().userId) {
      throw new NotFoundException(`Payment "${id}" not found`);
    }
    return this.view(order, null);
  }

  /** What checkout handed back to the browser or app. */
  async verify(
    id: string,
    payload: Record<string, unknown>,
  ): Promise<PaymentOrderView> {
    const order = await this.orders.findById(id);
    if (!order || order.payerUserId !== this.context.current().userId) {
      throw new NotFoundException(`Payment "${id}" not found`);
    }
    if (
      order.status !== PaymentOrderStatus.CREATED &&
      order.status !== PaymentOrderStatus.FAILED
    ) {
      return this.view(order, null);
    }
    const gateway = this.gateways.get(order.gateway);
    if (!gateway || !order.gatewayOrderId) {
      throw new ServiceUnavailableException({
        message: 'This payment can no longer be checked here',
        code: 'GATEWAY_UNAVAILABLE',
      });
    }
    let outcome: GatewayOutcome;
    try {
      outcome = await gateway.verifyCheckout(
        { gatewayOrderId: order.gatewayOrderId, amount: order.amount },
        payload,
      );
    } catch (err) {
      if (err instanceof GatewayVerificationError) {
        throw new BadRequestException({
          message: 'The payment could not be verified',
          code: 'PAYMENT_NOT_VERIFIED',
        });
      }
      throw err;
    }
    if (outcome.gatewayOrderId !== order.gatewayOrderId) {
      throw new BadRequestException({
        message: 'The payment could not be verified',
        code: 'PAYMENT_NOT_VERIFIED',
      });
    }
    await this.settle(order.id, outcome);
    return this.view((await this.orders.findById(order.id))!, null);
  }

  /**
   * Applies what the gateway said (checkout callback or webhook). Safe to
   * call any number of times: the order row is locked. A `failed` order
   * can still become `paid` (a later attempt on the same Razorpay order).
   * A capture whose amount or currency does not match stays
   * `needs_review` and is not booked. `paid` and `refunded` do not move.
   */
  settle(
    orderId: string,
    outcome: GatewayOutcome,
    options: { fromReview?: boolean } = {},
  ): Promise<void> {
    return this.ds.runInTransaction(async () => {
      const order = await this.orders.lock(orderId);
      if (
        !order ||
        order.status === PaymentOrderStatus.PAID ||
        order.status === PaymentOrderStatus.REFUNDED ||
        (order.status === PaymentOrderStatus.NEEDS_REVIEW &&
          !options.fromReview)
      ) {
        return;
      }
      if (outcome.status === 'failed') {
        if (order.status === PaymentOrderStatus.CREATED) {
          await this.orders.patch(order.id, {
            status: PaymentOrderStatus.FAILED,
            failureReason: outcome.reason.slice(0, 300),
          });
        }
        return;
      }
      const currencyMismatch =
        outcome.currency != null && outcome.currency !== order.currency;
      if (outcome.amount !== order.amount || currencyMismatch) {
        this.logger.error(
          `Order ${order.id}: gateway captured ${outcome.amount} ${outcome.currency ?? order.currency}, expected ${order.amount} ${order.currency}`,
        );
        await this.orders.patch(order.id, {
          status: PaymentOrderStatus.NEEDS_REVIEW,
          gatewayPaymentId: outcome.gatewayPaymentId,
          capturedAmount: outcome.amount,
          capturedCurrency: outcome.currency ?? null,
          failureReason: currencyMismatch
            ? 'Captured currency does not match the order'
            : 'Captured amount does not match the order',
        });
        return;
      }
      if (order.purpose === PaymentOrderPurpose.WALLET_TOPUP) {
        // All of what was captured goes on the wallet: nothing to allocate.
        await this.wallets.creditOnline(
          order.studentId!,
          outcome.amount,
          outcome.gatewayPaymentId,
        );
        await this.orders.patch(order.id, {
          status: PaymentOrderStatus.PAID,
          gatewayPaymentId: outcome.gatewayPaymentId,
          capturedAmount: outcome.amount,
          failureReason: null,
          paidAt: new Date(),
        });
        return;
      }
      const { paymentIds, allocated } = await this.allocate(
        order,
        outcome.gatewayPaymentId,
        Math.min(outcome.amount, order.amount),
      );
      await this.orders.patch(order.id, {
        status: PaymentOrderStatus.PAID,
        gatewayPaymentId: outcome.gatewayPaymentId,
        capturedAmount: outcome.amount,
        paymentIds,
        excess: outcome.amount - allocated,
        failureReason: null,
        paidAt: new Date(),
      });
    });
  }

  /**
   * Books a `needs_review` order whose capture now matches. An amount or
   * currency mismatch cannot be booked; the school refunds it instead.
   */
  async retry(id: string): Promise<PaymentOrderView> {
    const order = await this.orders.findById(id);
    if (!order) throw new NotFoundException(`Payment "${id}" not found`);
    if (order.status !== PaymentOrderStatus.NEEDS_REVIEW) {
      throw new ConflictException({
        message: 'Only a payment that needs review can be booked again',
        code: 'ORDER_NOT_REVIEWABLE',
      });
    }
    const currencyOff =
      order.capturedCurrency != null &&
      order.capturedCurrency !== order.currency;
    if (
      order.capturedAmount !== order.amount ||
      currencyOff ||
      !order.gatewayPaymentId ||
      !order.gatewayOrderId
    ) {
      throw new ConflictException({
        message: 'The captured amount does not match; refund it instead',
        code: 'PAYMENT_AMOUNT_MISMATCH',
      });
    }
    await this.settle(
      order.id,
      {
        status: 'paid',
        gatewayOrderId: order.gatewayOrderId,
        gatewayPaymentId: order.gatewayPaymentId,
        amount: order.capturedAmount,
        currency: order.currency,
      },
      { fromReview: true },
    );
    return this.view((await this.orders.findById(order.id))!, null);
  }

  /**
   * Sends the capture back to the gateway. A reviewed order has no
   * receipt. A paid order's receipts are cancelled only after the refund
   * succeeds; a refused refund leaves them valid.
   */
  async refund(id: string, reason: string): Promise<PaymentOrderView> {
    const order = await this.orders.findById(id);
    if (!order) throw new NotFoundException(`Payment "${id}" not found`);
    if (
      order.status !== PaymentOrderStatus.NEEDS_REVIEW &&
      order.status !== PaymentOrderStatus.PAID
    ) {
      throw new ConflictException({
        message: 'This payment cannot be refunded',
        code: 'ORDER_NOT_REFUNDABLE',
      });
    }
    const gateway = this.gateways.get(order.gateway);
    if (!gateway || !order.gatewayPaymentId) {
      throw new ServiceUnavailableException({
        message: 'This payment can no longer be refunded here',
        code: 'GATEWAY_UNAVAILABLE',
      });
    }
    const amount = order.capturedAmount ?? order.amount;
    if (
      order.purpose === PaymentOrderPurpose.WALLET_TOPUP &&
      order.status === PaymentOrderStatus.PAID &&
      order.studentId
    ) {
      const wallet = await this.wallets.view(order.studentId);
      if (amount > wallet.balance) {
        throw new ConflictException({
          message: 'The wallet no longer holds this top-up',
          code: 'WALLET_INSUFFICIENT',
        });
      }
    }
    try {
      await gateway.refund(order.gatewayPaymentId, amount);
    } catch (err) {
      this.logger.error(
        `Refund of order ${order.id} was refused: ${(err as Error).message}`,
      );
      throw new ConflictException({
        message: 'The gateway refused the refund',
        code: 'REFUND_FAILED',
      });
    }
    if (order.status === PaymentOrderStatus.PAID) {
      if (order.purpose === PaymentOrderPurpose.WALLET_TOPUP) {
        await this.wallets.debitOnline(order.studentId!, amount, reason);
      } else {
        for (const paymentId of order.paymentIds) {
          const receipt = await this.payments.receiptForPayment(paymentId);
          await this.payments.cancelReceipt(receipt.id, reason, {
            allowOnline: true,
          });
        }
      }
    }
    await this.orders.patch(order.id, {
      status: PaymentOrderStatus.REFUNDED,
      failureReason: null,
    });
    return this.view((await this.orders.findById(order.id))!, null);
  }

  /**
   * One payment per student over the order's lines, each line capped at
   * what it still owes now (a parent or the office may have paid part of
   * it since the order was made).
   */
  private async allocate(
    order: PaymentOrder,
    reference: string,
    budget: number,
  ): Promise<{ paymentIds: string[]; allocated: number }> {
    const owed = new Map<string, number>();
    for (const studentId of new Set(order.lines.map((l) => l.studentId))) {
      const { invoices } = await this.invoices.statement(studentId);
      for (const invoice of invoices) {
        if (!PAYABLE.includes(invoice.status)) continue;
        for (const line of invoice.lines ?? []) {
          if (!line.cancelled) owed.set(line.id, lineOutstanding(line));
        }
      }
    }
    const byStudent = new Map<
      string,
      { invoiceLineId: string; amount: number }[]
    >();
    let left = budget;
    for (const l of order.lines) {
      const amount = Math.min(l.amount, owed.get(l.invoiceLineId) ?? 0, left);
      if (amount <= 0) continue;
      left -= amount;
      const list = byStudent.get(l.studentId) ?? [];
      list.push({ invoiceLineId: l.invoiceLineId, amount });
      byStudent.set(l.studentId, list);
    }
    const paymentIds: string[] = [];
    for (const [studentId, allocations] of byStudent) {
      const amount = allocations.reduce((n, a) => n + a.amount, 0);
      const receipt = await this.payments.collect(
        {
          studentId,
          channel: PaymentChannel.ONLINE,
          amount,
          reference: reference.slice(0, 80),
          allocations,
        },
        { receivedBy: null },
      );
      paymentIds.push(receipt.paymentId);
    }
    return { paymentIds, allocated: budget - left };
  }

  /** Staff view: every online payment attempt, newest first. */
  async findAll(filter: FilterPaymentOrderDto) {
    const page = await this.orders.findPage(
      {
        where: filter.needsRefund
          ? { status: PaymentOrderStatus.PAID, excess: MoreThan(0) }
          : { status: filter.status },
        order: { createdAt: 'DESC' },
      },
      filter,
    );
    const items = page.items;
    const studentIds = [
      ...new Set(
        items.flatMap((o) => [
          ...o.lines.map((l) => l.studentId),
          ...(o.studentId ? [o.studentId] : []),
        ]),
      ),
    ];
    const names = new Map(
      (await this.students.findManyByIds(studentIds)).map((s) => [
        s.id,
        s.fullName,
      ]),
    );
    const receipts = await this.payments.receiptsForPayments(
      items.flatMap((o) => o.paymentIds),
    );
    // Keep the Paginated instance: the envelope adds `meta` for it.
    return Object.assign(page, {
      items: items.map((o) => ({
        id: o.id,
        status: o.status,
        amount: o.amount,
        currency: o.currency,
        gateway: o.gateway,
        gatewayPaymentId: o.gatewayPaymentId,
        capturedAmount: o.capturedAmount,
        capturedCurrency: o.capturedCurrency,
        excess: o.excess,
        failureReason: o.failureReason,
        createdAt: o.createdAt,
        paidAt: o.paidAt,
        purpose: o.purpose,
        students: [
          ...new Set([
            ...o.lines.map((l) => l.studentId),
            ...(o.studentId ? [o.studentId] : []),
          ]),
        ].map((id) => ({
          id,
          name: names.get(id) ?? '',
        })),
        receipts: o.paymentIds
          .map((id) => receipts.get(id))
          .filter((r): r is { id: string; number: string } => !!r),
      })),
    });
  }

  private async view(
    order: PaymentOrder,
    checkout: Record<string, unknown> | null,
  ): Promise<PaymentOrderView> {
    const receipts = await this.payments.receiptsForPayments(order.paymentIds);
    return {
      id: order.id,
      status: order.status,
      amount: order.amount,
      currency: order.currency,
      gateway: order.gateway,
      checkout,
      receiptIds: [...receipts.values()].map((r) => r.id),
      excess: order.excess,
      failureReason: order.failureReason,
    };
  }

  /** For the webhook: the order a gateway order id belongs to (this school). */
  findByGatewayOrder(gateway: string, gatewayOrderId: string) {
    return this.orders.findOne({ where: { gateway, gatewayOrderId } });
  }
}
