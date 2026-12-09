/**
 * The contract every payment gateway adapter implements (test, Razorpay,
 * later others). The rest of the system never talks to a gateway
 * directly: it creates orders, checks the checkout callback and reads
 * webhooks only through this interface. See doc/online-payments.md.
 */
export interface GatewayOrderInput {
  /** Our `payment_orders.id`; send it to the gateway as the receipt/notes. */
  orderId: string;
  orgId: string;
  /** Minor units (paise). */
  amount: number;
  currency: string;
  description: string;
  customer: { name: string | null; email: string | null; phone: string | null };
}

export interface GatewayOrder {
  gatewayOrderId: string;
  /**
   * What the browser or app needs to open checkout (for Razorpay: key id,
   * order id, amount, currency, prefill). Never secrets.
   */
  checkout: Record<string, unknown>;
}

/** What the gateway says happened to an order. */
export type GatewayOutcome =
  | {
      status: 'paid';
      gatewayOrderId: string;
      gatewayPaymentId: string;
      /** Minor units actually captured. */
      amount: number;
      /** Present when the gateway reports it. A mismatch is not booked. */
      currency?: string;
    }
  | { status: 'failed'; gatewayOrderId: string; reason: string };

export interface PaymentGateway {
  /** Stored on the order: `test`, `razorpay`. */
  readonly code: string;

  createOrder(input: GatewayOrderInput): Promise<GatewayOrder>;

  /**
   * Checks what checkout handed back to the browser/app (for Razorpay:
   * `razorpay_payment_id`, `razorpay_order_id`, `razorpay_signature`) and
   * says what happened. Throws when the payload is forged or doesn't
   * belong to `order`.
   */
  verifyCheckout(
    order: { gatewayOrderId: string; amount: number },
    payload: Record<string, unknown>,
  ): Promise<GatewayOutcome>;

  /**
   * Reads a webhook call. Throws when the signature is wrong; returns null
   * for events we don't act on.
   */
  parseWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ): Promise<GatewayOutcome | null>;

  /** Sends the captured amount back. Throws when the gateway refuses. */
  refund(paymentId: string, amount: number): Promise<void>;
}

export class GatewayVerificationError extends Error {}
