# Online payments

Parents pay school fees online from the parent portal (and, later, the
Android and iOS apps, which use the same API). The money becomes an ordinary
payment with a receipt, a ledger entry, an audit row and a "payment
received" notification, exactly like a payment taken at the school office.
Counter collection is unchanged.

## Phases

| Phase | What | Status |
| --- | --- | --- |
| 1 | Online fee payment: orders, gateway interface, test gateway, portal Pay now, webhook, reconciliation data | Done (test gateway) |
| 1 (partner) | Razorpay adapter (backend). Browser checkout still loads checkout.js in web-2 | Backend done |
| 2 | Pay for anything: trips, events, activities ("collections") | Done |
| 3 | Canteen wallet: top-ups, counter spending, spend alerts to parents | Done |
| 4 | Mobile apps: push notifications; SMS/WhatsApp for dues and payments | Planned |

## How it works

```
Parent portal / app                Backend                          Gateway
------------------                 -------                          -------
Pay now (picks bills) ──POST /portal/payment-orders──▶ payment_orders row
                                    gateway.createOrder() ─────────▶ order
                       ◀── { id, amount, gateway, checkout } ──
open checkout(checkout) ─────────────────────────────────────────▶ parent pays
                       ◀──────────────── checkout result ─────────
POST /portal/payment-orders/:id/verify { payload }
                                    gateway.verifyCheckout()
                                    settle() → PaymentService.collect(channel "online")
                                                                     │
                       POST /api/public/payment-webhooks/:gateway ◀──┘ (also)
                                    gateway.parseWebhook() → settle()
```

- `settle()` is idempotent: it locks the order row. A `created` or
  `failed` order can still become `paid` (a later attempt on the same
  gateway order). `paid` and `refunded` do not move, and `payment.failed`
  after either of those is ignored. The checkout callback and the webhook
  can both arrive, in any order, any number of times.
- A capture whose amount or currency does not match the order becomes
  `needs_review` and is not booked. Staff refund it
  (`POST /online-payments/:id/refund`, `fees:cancel_receipt`), which talks
  to the gateway first and only then cancels the receipts (or debits a
  canteen top-up). A refused refund leaves the receipts valid. Cancelling
  an online receipt from the counter is refused (`ONLINE_RECEIPT`).
  `POST /online-payments/:id/retry` (`fees:collect`) books a reviewed
  order only when the captured amount already matches.
- One payment and receipt per student in the order, allocated to the exact
  invoice lines the parent chose.
- If a line was settled at the counter between ordering and paying, only
  what is still owed is allocated; the rest is kept in
  `payment_orders.excess` for the school to refund (`GET
  /online-payments?needsRefund=true`).
- Online payments are recorded with `received_by` null (nobody at the
  school collected them). Staff can't record channel `online` by hand.

### Endpoints

| Method | Path | Who | What |
| --- | --- | --- | --- |
| GET | `/portal/payment-orders/options` | parent | `{ enabled, gateway }` |
| POST | `/portal/payment-orders` | parent | `{ studentIds, invoiceIds }` → order with `checkout`; send an `idempotency-key` header |
| GET | `/portal/payment-orders/:id` | parent | the order (poll after checkout) |
| POST | `/portal/payment-orders/:id/verify` | parent | `{ payload }` from checkout → order |
| POST | `/public/payment-webhooks/:gateway` | gateway | webhook, raw body signed |
| GET | `/online-payments?status=&needsRefund=` | staff (`fees:collect` or `ledger:read`) | every attempt, with receipts |
| POST | `/online-payments/:id/refund` | staff (`fees:cancel_receipt`) | send the capture back, then cancel receipts |
| POST | `/online-payments/:id/retry` | staff (`fees:collect`) | book a reviewed order whose capture matches |

### Switches

- `PAYMENT_GATEWAY` (backend env): `test`, `razorpay` or `none`. Unset means
  `test` in development and `none` in production; production refuses `test`.
- `fees.onlinePayments` (school setting, Settings → Fees): on by default.
  Pay now shows only when this is on and a gateway is configured.

## Events, trips and activities (Phase 2)

Staff: **Fees → Events & trips** (`fees:read` to see, `fees:bill` to change).

1. **Draft**: title, details, amount per student, pay-by date, the classes
   and sections, and who pays:
   - **Everyone** (required): exam fee, ID card. Opening bills every
     active student of those sections.
   - **Those who join** (optional): picnic, trip, club. Opening tells the
     families; a student is billed when the family joins in the portal (or
     staff press **Bill** for them at the counter).
2. **Open**: the sections' active students are snapshotted as members and
   families get a `collectionOpened` notification. Late admissions are
   added with **Bill**.
3. **Stop joining** (close) keeps the bills due. **Remind unpaid** sends a
   due reminder to each billed family that hasn't paid. **Call it off**
   cancels every unpaid bill (refused once anyone has paid: cancel those
   receipts first).

Every bill is an ordinary ad hoc invoice (line = the title), so it shows in
the parent's Pay online list, at the counter, in the dues report and in
receipts with no extra work. A family can say no, or change its mind while
the bill is unpaid (the bill is cancelled).

| Method | Path | Who |
| --- | --- | --- |
| GET/POST | `/collections`, GET/PATCH/DELETE `/collections/:id` | staff |
| POST | `/collections/:id/open`, `/close`, `/cancel`, `/members`, `/remind` | staff (`fees:bill`) |
| GET | `/portal/children/:id/collections` | parent |
| POST | `/portal/children/:id/collections/:cid/join`, `/decline` | parent |

Opening bills students one by one in a single transaction: fine for a few
classes; a whole-school required collection of thousands of students should
move to a background job later.

## Canteen wallets (Phase 3)

Every student has a canteen balance (created on first use).

- **Parents** (portal → Canteen): see the balance, today's spending and
  every purchase; add money online (same gateway as fees, order purpose
  `wallet_topup`, credited on capture); set a daily limit; freeze spending
  (lost ID card).
- **Counter** (Canteen → Counter, `canteen:sell`): scan or type the
  admission number (or search by name), tap menu items or add another item,
  charge. Refused when it would take the balance below zero, past the daily
  limit, or the wallet is frozen. Today's sales can be undone at the
  counter; older ones need `canteen:manage`.
- **Office** (Canteen → Wallets / Menu, `canteen:manage`): balances, cash
  or UPI top-ups, refunds, limits and freezing; the menu (quick buttons).
- **Families are told** (`walletTopup`, `canteenPurchase`, `walletLow`):
  every top-up, every purchase (in-app only by default: one email per
  samosa is too many) and once when the balance falls to the school's
  low-balance mark (Settings → Fees; re-armed by the next top-up).
- **Money**: every change is a `wallet_transactions` row with the balance
  after; the database refuses a negative balance. Top-ups (cash → cash
  book, UPI/online → bank book) and cash refunds are in the ledger;
  purchases move no cash.
- **Roles**: admins and accountants get both keys. For canteen staff,
  create a role with `canteen:sell` (Settings → Roles).

| Method | Path | Who |
| --- | --- | --- |
| GET | `/canteen/lookup?code=`, `/canteen/wallets/:studentId`, `/canteen/menu`, `/canteen/today` | counter |
| POST | `/canteen/sales`, `/canteen/sales/:id/reverse` | counter |
| GET | `/canteen/wallets?q=&low=` | office |
| POST | `/canteen/topups`, `/canteen/refunds`; PATCH `/canteen/wallets/:studentId`; `/canteen/menu` CRUD | office |
| GET/PATCH | `/portal/children/:id/wallet` | parent |
| POST | `/portal/payment-orders/topup` `{ studentId, amount }` | parent |

## Adding Razorpay (partner)

The backend adapter is in `gateways/razorpay.gateway.ts` and is selected
when `PAYMENT_GATEWAY=razorpay`. Test and live are the same calls; the key
id prefix (`rzp_test_` or `rzp_live_`) is what changes. Browser checkout in
web-2 is still the remaining piece. The contract the adapter follows:

### Backend

1. Create `backend/src/modules/online-payments/gateways/razorpay.gateway.ts`
   implementing `PaymentGateway` (`gateways/payment-gateway.ts`):
   - `code = 'razorpay'`.
   - `createOrder(input)`: `POST https://api.razorpay.com/v1/orders` with
     `amount` (paise), `currency`, `receipt: input.orderId`,
     `notes: { orgId, orderId }`. Return `gatewayOrderId` = Razorpay's
     `order_id` and `checkout` = `{ key: RAZORPAY_KEY_ID, order_id, amount,
     currency, name, description }` (never the secret).
   - `verifyCheckout(order, payload)`: check
     `HMAC_SHA256(order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)
     === razorpay_signature` and that `razorpay_order_id` equals
     `order.gatewayOrderId`; throw `GatewayVerificationError` otherwise.
     Fetch the payment to read the captured amount, then return
     `{ status: 'paid', … }` (or `failed`).
   - `parseWebhook(rawBody, headers)`: check `x-razorpay-signature` =
     `HMAC_SHA256(rawBody, RAZORPAY_WEBHOOK_SECRET)`; map `order.paid` /
     `payment.captured` to `paid` and `payment.failed` to `failed`; return
     null for other events.
2. Return it from `GatewayRegistry.build()` for `razorpay`.
3. Add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
   to `src/config/env.validation.ts` (required when
   `PAYMENT_GATEWAY=razorpay`) and to `.env.example`.
4. In the Razorpay dashboard, point the webhook at
   `https://<api host>/api/public/payment-webhooks/razorpay` with the
   events `order.paid`, `payment.captured`, `payment.failed`.
5. Where each school's money lands (Razorpay Route linked accounts, or each
   school's own account through the Partner program) only changes
   `createOrder` (for Route: `transfers` to the school's linked account) and
   adds a per-school account id; decide this before going live.

### Web (`web-2`)

Fill in `razorpayCheckout()` in `src/features/portal/checkout.ts`: load
`https://checkout.razorpay.com/v1/checkout.js`, open
`new Razorpay({ ...checkout, handler, modal: { ondismiss } })`, resolve
`{ kind: "done", payload: response }` from `handler` and `{ kind: "closed" }`
from `ondismiss`. `pay-online.tsx` already calls it and verifies the result.

### Mobile apps

Same API: create the order, open Razorpay's Android/iOS SDK with
`checkout`, post the SDK's success payload to `/verify`. The webhook covers
an app that closes before posting.

### Testing

- Local, no keys: `PAYMENT_GATEWAY=test` (the default) shows a test
  checkout with Pay / Decline.
- Razorpay test mode: test keys plus a tunnel (ngrok) for the webhook.
- Live checkout needs HTTPS on the school's address.
