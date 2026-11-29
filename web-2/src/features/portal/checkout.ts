// Gateway checkouts in the browser. The backend makes the order and says
// which gateway it used; each gateway opens its own checkout here and hands
// back what `POST /portal/payment-orders/:id/verify` checks. See
// doc/online-payments.md.

/** What checkout ended with: a payload to verify, or the parent closed it. */
export type CheckoutResult =
  { kind: "done"; payload: Record<string, unknown> } | { kind: "closed" }

/**
 * Razorpay Standard Checkout. To add: load
 * https://checkout.razorpay.com/v1/checkout.js once, open
 * `new Razorpay({ ...checkout, handler, modal: { ondismiss } })`, resolve
 * `{ kind: "done", payload: response }` from `handler` (it carries
 * razorpay_payment_id, razorpay_order_id, razorpay_signature) and
 * `{ kind: "closed" }` from `ondismiss`.
 */
export function razorpayCheckout(
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  checkout: Record<string, unknown>
): Promise<CheckoutResult> {
  return Promise.reject(new Error("Razorpay checkout is not added yet"))
}
