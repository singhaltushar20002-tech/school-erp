# 02 · Backend architecture

The backend is a NestJS 11 app in [`backend/`](../../backend). It exposes a
REST API under `/api` on port 3900 (Swagger docs at
`http://localhost:3900/api/docs` while it runs). All data is in one
PostgreSQL database.

## Folder layout

```
backend/src/
├── main.ts               starts the app (port, raw body for webhooks)
├── app.module.ts         lists every module; tenant middleware + exclusions
├── app.setup.ts          global pipes, filters, interceptors, helmet, CORS
├── config/               env loading + validation (env.validation.ts)
├── tenancy/              multi-school plumbing: org_id, RLS, tenant pool
├── common/               shared Nest pieces: guards, decorators, errors, DTOs
├── shared/               infrastructure: queue, mail, pdf, storage, cache, …
├── database/             data source for migrations, seeders
├── migrations/           every schema change, in order (timestamped)
├── i18n/                 backend translations (en, hi)
└── modules/              61 feature modules (students, fees, exams, …)
```

| Folder | Look here for |
| --- | --- |
| [`tenancy/`](../../backend/src/tenancy) | `OrgScopedEntity` (adds `org_id`), `BaseTenantRepository`, `TenantMiddleware`, `rls.ts` (row-level security), `TenantJobRunner` (background work as a school). |
| [`common/`](../../backend/src/common) | `auth/` (who the caller is, platform permissions), `guards/`, `decorators/` (`@CurrentUser`, `@ResponseMessage`, …), `errors/`, `filters/` (error envelope), `interceptors/` (response envelope), `dto/` (pagination). |
| [`shared/`](../../backend/src/shared) | `queue/` (jobs), `mail/`, `pdf/` (puppeteer), `storage/` (MinIO/S3), `cache/`, `locale/` (money and number formatting, i18n), `request-context/`, `hosts/`, `slug/`, `templates/`, `observability/`, `health/`. |
| [`modules/`](../../backend/src/modules) | One folder per feature. See [06 · Backend modules](06-backend-modules.md). |

## Anatomy of a feature module

Every feature follows the same shape (example: `modules/canteen/`):

```
canteen/
├── canteen.module.ts          wires the pieces; imports other modules it needs
├── controllers/               HTTP: routes, guards, permissions, DTO validation
│   ├── canteen.controller.ts        /api/canteen/*        (staff)
│   └── portal-wallet.controller.ts  /api/portal/children/:id/wallet (parents)
├── services/                  business rules; transactions; events; audit
│   └── wallet.service.ts
├── repositories/              database access, always scoped to one school
│   └── canteen.repositories.ts
├── entities/                  TypeORM classes = tables
│   └── canteen.entity.ts
├── dto/                       request bodies and query strings (class-validator)
│   └── canteen.dto.ts
└── *.spec.ts                  unit tests next to the code
```

A small module with one controller, service and repository keeps them flat
(`classes/classes.controller.ts`, …) instead of subfolders.

```mermaid
flowchart TB
    C[Controller<br/>route + guards + DTO] --> S[Service<br/>rules, transaction]
    S --> R[Repository<br/>scoped to org_id]
    R --> DB[(PostgreSQL)]
    S --> O[Other modules' services<br/>never their repositories]
    S --> E[DomainEventService<br/>outbox]
    S --> A[AuditService<br/>audit_logs]
    S --> J[JobQueue<br/>background work]
```

**Rule:** modules talk to each other through exported **services**, never
through another module's repository.

## Multi-school (tenancy)

Every school-owned table extends `OrgScopedEntity`, which adds `org_id`.
School isolation is enforced twice:

1. **In code** – `BaseTenantRepository` wraps TypeORM so every `find`,
   `save`, `update`, `delete` automatically adds `org_id = <this school>`.
   Unsafe calls (`query`, `upsert`, …) throw. Query builders are not
   rewritten, so code using them adds `orgId` itself.
2. **In the database** – PostgreSQL row-level security (`rls.ts`). Each
   request's connection runs `set_config('app.org_id', …)` and logs in as a
   restricted role (`school_erp_app`). The policy `org_isolation` hides
   every row of another school even if the code forgot a filter.

```mermaid
sequenceDiagram
    participant Req as Request (x-tenant-id: greenfield)
    participant MW as TenantMiddleware
    participant DS as TENANT_DATASOURCE
    participant DB as PostgreSQL
    Req->>MW: which school?
    MW->>MW: slug → org id (header, subdomain or custom domain, cached)
    MW->>DS: req.orgId = 457e…
    DS->>DB: take a pooled connection as school_erp_app
    DS->>DB: set_config('app.org_id', '457e…')
    Note over DB: RLS now shows only this school's rows
    DS-->>Req: request-scoped repositories use this connection
    Note over Req,DB: after the response: TenantCleanupInterceptor resets and releases it
```

Platform routes (organizations, platform users, plans, public pages,
webhooks) are excluded from the tenant middleware in
[`app.module.ts`](../../backend/src/app.module.ts) and use the root
connection.

## Authentication: two realms

| Realm | Who | Sign-in endpoint | Guard | Token carries |
| --- | --- | --- | --- | --- |
| Platform | Platform team (admin console) | `POST /api/platform/auth/login` | `PlatformJwtAuthGuard` | user id, `platformRole`, session id. Never an `orgId`. |
| Tenant | School staff, parents, students | `POST /api/auth/login` | `JwtAuthGuard` | user id, `orgId`, `isAdmin`, session id |

- Every sign-in is a row in `user_sessions`. Access tokens are short-lived;
  refresh tokens rotate, and re-using an old refresh token revokes the
  whole sign-in.
- Passwords live on the global `users` row; school access lives on
  `memberships` (role in that school, school admin flag, status).
- Google sign-in, school-host handoff and password resets are in
  `modules/auth` and `modules/oauth`.

## Authorization: permissions, scope, plans

Every tenant endpoint is guarded like this:

```ts
@Controller('payments')
@UseGuards(JwtAuthGuard, PermissionsGuard)   // signed in + permission check
@RequireModule(PLAN_MODULES.FEES)            // the school's plan includes Fees
export class PaymentController {
  @Post()
  @RequirePermissions(PERMISSIONS.FEES_COLLECT)  // any one of the listed keys
  collect(@Body() dto: CreatePaymentDto) { … }
}
```

- **Permissions** are code-defined keys (`resource:action`) in
  [`rbac/permissions.catalog.ts`](../../backend/src/modules/rbac/permissions.catalog.ts).
  Roles store lists of keys per school. School admins skip the check.
- **Scope**: teacher roles are "assigned" scope. `AccessScope` limits them
  to the sections and subjects they teach today.
- **Plans**: `@RequireModule` refuses a feature the school's plan doesn't
  include; `EntitlementService.assertLimit` enforces counts (students,
  storage, users).

Details and the full role list: [04 · Users and roles](04-users-and-roles.md).

## Request pipeline (what runs, in order)

```mermaid
flowchart LR
    A[RequestIdMiddleware<br/>x-request-id] --> B[TenantMiddleware<br/>org from host/header]
    B --> C[Throttler guard<br/>rate limit]
    C --> D[JwtAuthGuard<br/>valid session?]
    D --> E[PermissionsGuard<br/>has key?]
    E --> F[PlanModuleGuard<br/>plan allows?]
    F --> G[ValidationPipe<br/>DTO whitelist]
    G --> H[Controller → Service]
    H --> I[ResponseEnvelopeInterceptor<br/>success, data, meta]
    H -. error .-> J[GlobalExceptionFilter<br/>success false, code]
```

Every answer has the same shape:

```json
{ "success": true, "statusCode": 200, "message": "Payments", "data": [ … ], "meta": { "page": 1, "limit": 20, "total": 87, "totalPages": 5 } }
{ "success": false, "statusCode": 409, "message": "Not enough balance", "code": "WALLET_INSUFFICIENT" }
```

Error codes are listed in [`doc/error-codes.md`](../error-codes.md).

## Background work

| Mechanism | Where | Used for |
| --- | --- | --- |
| **Job queues** (Redis, BullMQ) | `shared/queue`, handlers marked `@JobHandler(queue, name)` | PDFs (receipts, report cards, ID cards, payslips), Excel imports, exports, billing runs, emails, rollover, promotions, tabulation |
| **Tracked jobs** | `modules/jobs` | Jobs the user waits on: `POST` returns a job, the page polls `GET /api/jobs/:id` until it has a `downloadUrl` |
| **Schedulers** | `@Interval` / `@Cron` | Fees calendar (monthly bills, late fines, due reminders, nightly check), notifications every minute, custom-domain DNS checks, idempotency-key cleanup |
| **Tenant job runner** | `tenancy/tenant-job.runner.ts` | Lets a job or webhook act as one school with RLS on, exactly like a request |

Queues: `mail`, `notifications`, `pdf`, `imports`, `billing`, `exports`,
`academic`.

## Events and notifications

```mermaid
flowchart LR
    S[Service<br/>e.g. PaymentService.collect] -->|same transaction| E[(domain_events<br/>outbox)]
    E -->|every minute| D[EventDispatcherService]
    D --> N[NotificationService.notify]
    N --> IA[(notifications<br/>in-app bell)]
    N --> Q[notifications queue] --> M[Email via Mailpit / SMTP]
    N --> L[(delivery_logs)]
```

Events today: `payment.received`, `fees.due_reminder`, `results.published`,
`attendance.submitted`, `collection.opened`, `wallet.topup`,
`wallet.purchase`, `wallet.low`. Message text comes from
`notifications/notification-templates.ts` and can be changed per school.

## Other building blocks (use them, don't rebuild them)

| Need | Use |
| --- | --- |
| Multi-step write | `ds.runInTransaction(async () => …)`; all repositories of the request join it |
| Audit trail | `AuditService.record({ action, entityType, entityId, before, after })` |
| Receipt / invoice / student numbers | `NumberingService.nextFormatted()` inside the same transaction |
| School's "today" and settings | `SettingsService.today()`, `getSection('fees')` |
| Files | `FileService.upload(file, purpose)`, signed URLs for download |
| PDFs | `PdfService.render(template, data)` from a `pdf` job |
| Money for people | `formatMoney` (Indian grouping, currency) |
| Safe retries | `@Idempotent()` + an `idempotency-key` header |
| Sensitive columns | `EncryptedColumn` transformer |
| Online payments | `GatewayRegistry` → Razorpay or test gateway ([online-payments.md](../online-payments.md)) |

## Configuration

Environment files are read in this order (first wins): `.env.local`,
`.env`, `.env.development`. Every variable is validated in
[`config/env.validation.ts`](../../backend/src/config/env.validation.ts);
the app refuses to start with a bad value. Important ones: `DB_*`,
`DB_APP_USERNAME` (the restricted RLS role), `REDIS_*`, `JWT_SECRET`,
`MAIL_*`, `S3_*`, `ROOT_DOMAIN`, `PAYMENT_GATEWAY`, `RAZORPAY_*`.
