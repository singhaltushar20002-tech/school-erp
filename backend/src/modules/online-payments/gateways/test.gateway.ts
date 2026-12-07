import { randomUUID } from 'node:crypto';
import {
  GatewayOrder,
  GatewayOrderInput,
  GatewayOutcome,
  GatewayVerificationError,
  PaymentGateway,
} from './payment-gateway';

/**
 * A pretend gateway for development and demos: the portal shows its own
 * "pay" / "fail" dialog and posts `{ outcome }` back. Never available in
 * production (env validation refuses `PAYMENT_GATEWAY=test` there).
 */
export class TestGateway implements PaymentGateway {
  readonly code = 'test';

  createOrder(input: GatewayOrderInput): Promise<GatewayOrder> {
    const gatewayOrderId = `test_order_${randomUUID()}`;
    return Promise.resolve({
      gatewayOrderId,
      checkout: {
        orderId: gatewayOrderId,
        amount: input.amount,
        currency: input.currency,
        description: input.description,
      },
    });
  }

  verifyCheckout(
    order: { gatewayOrderId: string; amount: number },
    payload: Record<string, unknown>,
  ): Promise<GatewayOutcome> {
    if (payload.outcome === 'success') {
      return Promise.resolve({
        status: 'paid',
        gatewayOrderId: order.gatewayOrderId,
        gatewayPaymentId: `test_pay_${randomUUID()}`,
        amount: order.amount,
      });
    }
    if (payload.outcome === 'failure') {
      return Promise.resolve({
        status: 'failed',
        gatewayOrderId: order.gatewayOrderId,
        reason: 'Declined in the test checkout',
      });
    }
    return Promise.reject(
      new GatewayVerificationError('Unknown test checkout outcome'),
    );
  }

  /** The test gateway sends no webhooks. */
  parseWebhook(): Promise<GatewayOutcome | null> {
    return Promise.resolve(null);
  }

  /** Nothing to reverse at a bank; the local receipt cancel is the record. */
  refund(): Promise<void> {
    return Promise.resolve();
  }
}
