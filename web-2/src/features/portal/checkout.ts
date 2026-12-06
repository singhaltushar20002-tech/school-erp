// Gateway checkouts in the browser. The backend makes the order and says
// which gateway it used; each gateway opens its own checkout here and hands
// back what `POST /portal/payment-orders/:id/verify` checks. See
// doc/online-payments.md.

/** What checkout ended with: a payload to verify, or the parent closed it. */
export type CheckoutResult =
  { kind: "done"; payload: Record<string, unknown> } | { kind: "closed" }

const RAZORPAY_SCRIPT = "https://checkout.razorpay.com/v1/checkout.js"

interface RazorpayInstance {
  open(): void
  on(event: string, handler: (response: unknown) => void): void
}

type RazorpayConstructor = new (
  options: Record<string, unknown>
) => RazorpayInstance

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor
  }
}

let loading: Promise<RazorpayConstructor> | null = null

/** Loads Razorpay's checkout script once (a retry after a failed load). */
function loadRazorpay(): Promise<RazorpayConstructor> {
  if (window.Razorpay) return Promise.resolve(window.Razorpay)
  loading ??= new Promise<RazorpayConstructor>((resolve, reject) => {
    const script = document.createElement("script")
    script.src = RAZORPAY_SCRIPT
    script.async = true
    script.onload = () =>
      window.Razorpay
        ? resolve(window.Razorpay)
        : reject(new Error("Razorpay checkout did not load"))
    script.onerror = () => {
      script.remove()
      reject(new Error("Razorpay checkout could not be loaded"))
    }
    document.head.appendChild(script)
  }).catch((error: unknown) => {
    loading = null
    throw error
  })
  return loading
}

/** Drops empty prefill values: Razorpay shows "null" for them. */
function withoutEmptyPrefill(
  checkout: Record<string, unknown>
): Record<string, unknown> {
  const prefill = checkout.prefill as Record<string, unknown> | undefined
  if (!prefill) return checkout
  return {
    ...checkout,
    prefill: Object.fromEntries(
      Object.entries(prefill).filter(([, v]) => v !== null && v !== "")
    ),
  }
}

/**
 * Razorpay Standard Checkout with the options the backend sent (key,
 * order id, amount, currency, name, description, prefill). Resolves with
 * Razorpay's success response (razorpay_payment_id, razorpay_order_id,
 * razorpay_signature) for the server to verify, or `closed` when the
 * parent closes it without paying. A failed attempt keeps the checkout
 * open so the parent can try another way; the webhook records failures.
 */
export async function razorpayCheckout(
  checkout: Record<string, unknown>,
  brand: { name?: string; color?: string | null; logoUrl?: string | null } = {}
): Promise<CheckoutResult> {
  const Razorpay = await loadRazorpay()
  return new Promise<CheckoutResult>((resolve) => {
    let settled = false
    const done = (result: CheckoutResult) => {
      if (settled) return
      settled = true
      resolve(result)
    }
    const instance = new Razorpay({
      ...withoutEmptyPrefill(checkout),
      // The school's own name, color and logo (an HTTPS logo only: the
      // checkout page is HTTPS).
      ...(brand.name && { name: brand.name }),
      ...(brand.color && { theme: { color: brand.color } }),
      ...(brand.logoUrl?.startsWith("https://") && { image: brand.logoUrl }),
      handler: (response: Record<string, unknown>) =>
        done({ kind: "done", payload: response }),
      modal: {
        ondismiss: () => done({ kind: "closed" }),
        confirm_close: true,
      },
      retry: { enabled: true },
    })
    instance.open()
  })
}
