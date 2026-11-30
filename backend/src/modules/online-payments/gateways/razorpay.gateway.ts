import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  GatewayOrder,
  GatewayOrderInput,
  GatewayOutcome,
  GatewayVerificationError,
  PaymentGateway,
} from './payment-gateway';

const API = 'https://api.razorpay.com/v1';

interface RazorpayPayment {
  id?: string;
  order_id?: string;
  amount?: number;
  currency?: string;
  status?: string;
  error_description?: string;
}

/**
 * Razorpay Orders API. Test and live are the same calls; the key id
 * (`rzp_test_` or `rzp_live_`) decides which account is charged. Orders
 * are captured automatically, so a successful payment is `captured`.
 */
export class RazorpayGateway implements PaymentGateway {
  readonly code = 'razorpay';

  constructor(
    private readonly keyId: string,
    private readonly keySecret: string,
    private readonly webhookSecret: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async createOrder(input: GatewayOrderInput): Promise<GatewayOrder> {
    const body = await this.request<{ id: string }>('POST', '/orders', {
      amount: input.amount,
      currency: input.currency,
      receipt: input.orderId,
      payment_capture: 1,
      notes: { orgId: input.orgId, orderId: input.orderId },
    });
    return {
      gatewayOrderId: body.id,
      checkout: {
        key: this.keyId,
        order_id: body.id,
        amount: input.amount,
        currency: input.currency,
        name: 'School fees',
        description: input.description,
        prefill: {
          name: input.customer.name,
          email: input.customer.email,
          contact: input.customer.phone,
        },
      },
    };
  }

  async verifyCheckout(
    order: { gatewayOrderId: string; amount: number },
    payload: Record<string, unknown>,
  ): Promise<GatewayOutcome> {
    const paymentId = payload.razorpay_payment_id;
    const orderId = payload.razorpay_order_id;
    const signature = payload.razorpay_signature;
    if (
      typeof paymentId !== 'string' ||
      typeof orderId !== 'string' ||
      typeof signature !== 'string'
    ) {
      throw new GatewayVerificationError('Incomplete checkout payload');
    }
    if (orderId !== order.gatewayOrderId) {
      throw new GatewayVerificationError('Checkout is for a different order');
    }
    const expected = createHmac('sha256', this.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    if (!signaturesMatch(expected, signature)) {
      throw new GatewayVerificationError('Checkout signature is wrong');
    }
    return this.outcomeFromPayment(await this.fetchPayment(paymentId), orderId);
  }

  parseWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<GatewayOutcome | null> {
    const given = header(headers, 'x-razorpay-signature');
    const expected = createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex');
    if (!given || !signaturesMatch(expected, given)) {
      return Promise.reject(
        new GatewayVerificationError('Webhook signature is wrong'),
      );
    }
    let event: {
      event?: string;
      payload?: { payment?: { entity?: RazorpayPayment } };
    };
    try {
      event = JSON.parse(rawBody.toString('utf8')) as typeof event;
    } catch {
      return Promise.reject(
        new GatewayVerificationError('Webhook body is not JSON'),
      );
    }
    const payment = event.payload?.payment?.entity;
    if (!payment?.order_id) return Promise.resolve(null);
    if (event.event === 'payment.captured' || event.event === 'order.paid') {
      return Promise.resolve(
        this.outcomeFromPayment(payment, payment.order_id),
      );
    }
    if (event.event === 'payment.failed') {
      return Promise.resolve({
        status: 'failed',
        gatewayOrderId: payment.order_id,
        reason: payment.error_description || 'Payment failed',
      });
    }
    return Promise.resolve(null);
  }

  async refund(paymentId: string, amount: number): Promise<void> {
    await this.request('POST', `/payments/${paymentId}/refund`, { amount });
  }

  private async fetchPayment(paymentId: string): Promise<RazorpayPayment> {
    return this.request<RazorpayPayment>('GET', `/payments/${paymentId}`);
  }

  private outcomeFromPayment(
    payment: RazorpayPayment,
    orderId: string,
  ): GatewayOutcome {
    if (!payment.id || payment.amount == null) {
      throw new GatewayVerificationError('Razorpay payment is incomplete');
    }
    if (payment.status !== 'captured') {
      return {
        status: 'failed',
        gatewayOrderId: orderId,
        reason: payment.error_description || `Payment is ${payment.status}`,
      };
    }
    return {
      status: 'paid',
      gatewayOrderId: orderId,
      gatewayPaymentId: payment.id,
      amount: payment.amount,
      currency: payment.currency,
    };
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
  ): Promise<T> {
    const res = await this.fetchImpl(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      throw new GatewayVerificationError(
        `Razorpay ${method} ${path} failed (${res.status})`,
      );
    }
    return (await res.json()) as T;
  }
}

function header(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const value = headers[name] ?? headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

function signaturesMatch(expected: string, given: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}
