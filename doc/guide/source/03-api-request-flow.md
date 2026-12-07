# 03 · API request flow

How a click in the browser becomes a database change and comes back. The
short version: **the browser never talks to the backend directly.** It
talks to the web app on the same address (`/api/...`), and the web app's
BFF ("backend for frontend") forwards the call with the user's token.

## 1. Opening a page

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant P as web-2 proxy.ts
    participant N as Next.js page (server)
    participant API as Backend :3900
    B->>P: GET greenfield.localhost:3000/dashboard/fees/collect
    P->>P: resolve host → school "greenfield"
    P->>P: read sealed session cookie, refresh token if about to expire
    P->>P: gates: signed in? must change password? onboarding done?
    P->>N: rewrite to /school/dashboard/fees/collect (internal tree)
    N->>API: (optional) server-side fetch with bearer + x-tenant-id
    API-->>N: data
    N-->>B: HTML + React app (+ security headers, CSP nonce)
```

Files: [`web-2/src/proxy.ts`](../../web-2/src/proxy.ts),
[`lib/tenancy/resolve-host.ts`](../../web-2/src/lib/tenancy/resolve-host.ts),
[`lib/auth/home.ts`](../../web-2/src/lib/auth/home.ts) (the gates),
[`lib/api/server.ts`](../../web-2/src/lib/api/server.ts) (server-side calls).

## 2. A data call from the page (the BFF)

```mermaid
sequenceDiagram
    autonumber
    participant UI as React component<br/>(TanStack Query)
    participant BFF as web-2 /api/[...path]
    participant API as Backend
    participant DB as PostgreSQL
    UI->>BFF: GET /api/students?q=ira<br/>x-requested-with: school-erp
    BFF->>BFF: CSRF check (custom header + same Origin)
    BFF->>BFF: is this path allowed through? (never token endpoints)
    BFF->>BFF: unseal cookie → access token (refresh if needed)
    BFF->>API: GET /api/students?q=ira<br/>Authorization: Bearer …<br/>x-tenant-id: greenfield
    API->>API: tenant middleware → guards → controller → service
    API->>DB: SELECT … (RLS: only Greenfield rows)
    DB-->>API: rows
    API-->>BFF: { success, data, meta }
    BFF-->>UI: same JSON (401 → refresh once, then SESSION_EXPIRED)
    UI->>UI: apiFetch unwraps data, Query caches it
```

Files: [`app/api/[...path]/route.ts`](../../web-2/src/app/api) →
[`lib/bff/handler.ts`](../../web-2/src/lib/bff/handler.ts),
[`lib/bff/rules.ts`](../../web-2/src/lib/bff/rules.ts) (what may pass, CSRF),
[`lib/api/client.ts`](../../web-2/src/lib/api/client.ts) (`apiFetch`,
`apiFetchPage` used by every `features/*/api.ts`).

## 3. Signing in

Tokens never reach browser JavaScript. Sign-in is a **server action** that
calls the backend and stores the tokens in an encrypted, HTTP-only cookie.

```mermaid
sequenceDiagram
    autonumber
    participant B as Login form
    participant SA as Server action signIn()<br/>features/auth/actions.ts
    participant API as Backend /api/auth/login
    participant DB as PostgreSQL
    B->>SA: email or phone + password
    SA->>API: POST /auth/login (x-tenant-id from host)
    API->>DB: users: check password (lockout after 5 tries)
    API->>DB: memberships: active member of this school?
    API->>DB: user_sessions: new session
    API-->>SA: access_token, refresh_token, user, organization
    SA->>SA: seal(session) → cookie school_erp_session (HttpOnly, host-only)
    SA-->>B: redirect to /dashboard, or /student for parents
```

- The admin console does the same with `POST /api/platform/auth/login` and
  the cookie `school_erp_admin`.
- Moving from the admin console into a school uses a one-time **handoff
  code** (`/auth/handoff`), because cookies are per address.
- Signing out revokes the `user_sessions` row; "sign out everywhere"
  revokes all of them.

## 4. A write that changes several tables (collect a fee at the counter)

```mermaid
sequenceDiagram
    autonumber
    participant UI as Collect fees screen
    participant C as PaymentController
    participant S as PaymentService.collect
    participant DB as PostgreSQL (one transaction)
    UI->>C: POST /api/payments { studentId, amount, channel } + idempotency-key
    C->>C: JwtAuthGuard, PermissionsGuard(fees:collect), plan has Fees, DTO valid
    C->>S: collect(dto)
    S->>DB: BEGIN
    S->>DB: lock the student's open invoice lines (FOR UPDATE)
    S->>DB: INSERT payments
    S->>DB: INSERT payment_allocations (oldest dues first)
    S->>DB: UPDATE invoice_lines / invoices totals
    S->>DB: next receipt number (numbering_sequences, locked)
    S->>DB: INSERT receipts, ledger_entries, audit_logs
    S->>DB: INSERT domain_events (payment.received)
    S->>DB: COMMIT
    S-->>UI: receipt
    Note over DB: a minute later the dispatcher turns the event into a notification for the parents
```

If anything fails, the whole transaction rolls back: no half-saved payment.
Sending the same `idempotency-key` again returns the first answer instead of
charging twice.

## 5. Online payment (Razorpay)

```mermaid
sequenceDiagram
    autonumber
    participant B as Parent's browser
    participant API as Backend
    participant RZ as Razorpay
    B->>API: POST /api/portal/payment-orders { studentIds, invoiceIds }
    API->>API: payment_orders row (status created)
    API->>RZ: POST /v1/orders (amount in paise)
    RZ-->>API: order_id
    API-->>B: { id, gateway: razorpay, checkout: { key, order_id, … } }
    B->>RZ: Razorpay checkout pop-up (UPI / card / net banking)
    RZ-->>B: razorpay_payment_id, order_id, signature
    B->>API: POST /api/portal/payment-orders/:id/verify { payload }
    API->>API: check HMAC signature, fetch payment, amount matches?
    API->>API: settle(): lock order → PaymentService.collect(channel online) → receipt
    API-->>B: status paid, receipt ids
    RZ-)API: webhook POST /api/public/payment-webhooks/razorpay (also settles, idempotent)
```

Canteen top-ups use the same flow with `POST /portal/payment-orders/topup`;
settling credits the wallet instead of paying invoices. Details:
[`doc/online-payments.md`](../online-payments.md).

## 6. Something slow (a PDF)

```mermaid
sequenceDiagram
    autonumber
    participant UI as Page
    participant API as Backend
    participant Q as Redis queue "pdf"
    participant W as Job handler
    participant S3 as MinIO
    UI->>API: POST /api/receipts/:id/pdf
    API->>Q: enqueue job, jobs row (status queued)
    API-->>UI: { id: job }
    W->>Q: picks the job
    W->>W: TenantJobRunner.run(orgId) → render HTML → puppeteer PDF
    W->>S3: upload file, jobs row → done, fileId
    loop every second or so
        UI->>API: GET /api/jobs/:id
        API-->>UI: status, then downloadUrl (signed, short-lived)
    end
    UI->>S3: open downloadUrl
```

## 7. Calls with no signed-in user

| Path | Used by |
| --- | --- |
| `/api/public/*` | School home page data, slug checks, certificate verification, sign-up, find-my-school, geo lists |
| `/api/public/payment-webhooks/:gateway` | Razorpay's server (signature-checked) |
| `/api/oauth/google/*` | Google sign-in redirects |
| `/api/health`, `/api/metrics` | Monitoring (`metrics` needs a token) |

## Where a request ends up: URL prefix → module

| URL starts with | Module folder (`backend/src/modules/…`) |
| --- | --- |
| `/auth`, `/platform/auth`, `/users` | `auth`, `users` |
| `/organizations`, `/domains`, `/settings/slug` | `organizations` |
| `/platform/plans` | `plans` |
| `/students`, `/guardians`, `/enrollments` | `students`, `guardians`, `enrollments`, `student-overview` |
| `/academic-years`, `/classes`, `/sections`, `/subjects`, `/class-subjects`, `/terms`, `/shifts`, `/rooms` | academic setup modules of the same names |
| `/class-teachers`, `/subject-teachers` | `teaching` |
| `/attendance`, `/student-leaves` | `attendance` |
| `/exams`, `/mark-sheets`, `/results`, `/result-definitions` | `exams`; `/grading-systems` → `grading` |
| `/fees`, `/invoices`, `/payments`, `/receipts`, `/fee-*`, `/expenses`, `/ledger` | `fees` |
| `/online-payments`, `/portal/payment-orders`, `/public/payment-webhooks` | `online-payments` |
| `/collections` | `collections` |
| `/canteen` | `canteen` |
| `/portal/*` | `portal` (plus `canteen`, `collections`, `online-payments` for their parts) |
| `/notices`, `/notifications`, `/notification-templates`, `/communication-log` | `notices`, `notifications` |
| `/jobs` | `jobs` |
| `/dashboards`, `/reports` | `reports` |

The full list with every module is in [06 · Backend modules](06-backend-modules.md).
