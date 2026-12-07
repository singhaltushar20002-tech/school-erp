# 10 · Code map: which code is where

Start here when you know **what** you want to change and need **where**.
Paths are from the repository root. `B` = `backend/src`, `W` = `web-2/src`.

## "I want to change…"

| I want to… | Backend | Web |
| --- | --- | --- |
| Change what a screen looks like | — | `W/features/<area>/components/<screen>.tsx` |
| Change a label or message on screen | — | `web-2/messages/en.json` + `hi.json` |
| Add a menu item in the staff sidebar | — | `W/features/shell/nav/config.ts` (+ label in `nav.labels`) |
| Add a tab in the parent portal | — | `W/features/portal/portal-nav.ts`, page in `W/app/school/student/<tab>/page.tsx` |
| Add a new page (URL) for staff | — | `W/app/school/dashboard/<path>/page.tsx` → renders a feature component |
| Change a business rule (e.g. what a payment allows) | `B/modules/<module>/services/*.service.ts` | — |
| Change what an endpoint accepts | `B/modules/<module>/dto/*.dto.ts` | the matching `W/features/<area>/api.ts` type |
| Add an endpoint | `B/modules/<module>/controllers/*.controller.ts` | call it from `W/features/<area>/api.ts` |
| Add a column or table | `B/modules/<module>/entities/*.entity.ts` + a new migration in `B/migrations/` | — |
| Add a permission | `B/modules/rbac/permissions.catalog.ts`, roles in `rbac/system-roles.seed.ts`, a migration for existing schools | `<Can permission>`, nav `permission` |
| Change who may call an endpoint | `@RequirePermissions(...)` on the controller method | — |
| Put a feature behind a plan | `@RequireModule(PLAN_MODULES.X)`, `B/modules/plans/plans.catalog.ts` | — |
| Change a notification's text | `B/modules/notifications/notification-templates.ts` (defaults; schools can override in Communication → Templates) | — |
| Send a new kind of notification | record a `DOMAIN_EVENTS.X` in the service; handle it in `B/modules/notices/services/event-dispatcher.service.ts` | label in `communicationScreens.events` |
| Change an email's layout | `B/shared/mail/templates/` | — |
| Change a PDF (receipt, report card, ID card) | `B/shared/pdf/templates/<kind>/*.hbs` + the module's `*.job.ts` | — |
| Add a school setting | `B/modules/settings/settings.types.ts`, `settings.defaults.ts`, its DTO | `W/features/settings/components/school-settings.tsx` |
| Change money / number formatting | `B/shared/locale/format.ts` | `W/lib/format.ts`, `W/features/settings/use-school-format.ts` |
| Change the payment gateway | `B/modules/online-payments/gateways/` (`razorpay.gateway.ts`, `gateway.registry.ts`) | `W/features/portal/checkout.ts` |
| Change security headers / allowed outside sites | — | `W/lib/security/security-headers.ts` |
| Change how hosts map to schools | `B/tenancy/tenant.middleware.ts` | `W/lib/tenancy/resolve-host.ts`, `W/proxy.ts` |
| Change sign-in / sessions | `B/modules/auth/` | `W/features/auth/actions.ts`, `W/lib/auth/` |
| Change an environment variable | `B/config/env.validation.ts` + `backend/.env.example` | `W/config/env.ts` |
| Add a background job | a provider with `@JobHandler(QUEUES.x, 'name')`; start it with `JobService.start()` | poll `GET /jobs/:id` |
| Add a scheduled task | a provider with `@Interval` / `@Cron` (see `fees/fee.scheduler.ts`) | — |
| Change the admin console | `B/modules/organizations`, `users`, `plans`, `audit` | `W/features/platform/console/`, `W/app/admin/` |
| Change demo data | `backend/scripts/demo-seed.ts` | — |

## Backend: the files that matter most

| File | What it holds |
| --- | --- |
| [`backend/src/main.ts`](../../backend/src/main.ts) | Start-up |
| [`backend/src/app.module.ts`](../../backend/src/app.module.ts) | Every module; routes excluded from the tenant middleware; global guards |
| [`backend/src/app.setup.ts`](../../backend/src/app.setup.ts) | Validation pipe, response envelope, error filter, helmet, CORS, trust proxy |
| [`backend/src/config/env.validation.ts`](../../backend/src/config/env.validation.ts) | Every environment variable and its rules |
| [`backend/src/tenancy/`](../../backend/src/tenancy) | `org-scoped.entity.ts`, `base-tenant.repository.ts`, `org-scoped-repository.ts`, `tenant.middleware.ts`, `rls.ts`, `tenant-job.runner.ts` |
| [`backend/src/modules/rbac/permissions.catalog.ts`](../../backend/src/modules/rbac/permissions.catalog.ts) | Every permission key |
| [`backend/src/modules/rbac/system-roles.seed.ts`](../../backend/src/modules/rbac/system-roles.seed.ts) | Built-in school roles |
| [`backend/src/common/auth/platform-permissions.ts`](../../backend/src/common/auth/platform-permissions.ts) | Platform roles and what they may do |
| [`backend/src/modules/plans/plans.catalog.ts`](../../backend/src/modules/plans/plans.catalog.ts) | Plans, modules, limits |
| [`backend/src/modules/settings/settings.defaults.ts`](../../backend/src/modules/settings/settings.defaults.ts) | Every school setting's default |
| [`backend/src/modules/domain-events/domain-events.ts`](../../backend/src/modules/domain-events/domain-events.ts) | Every event type |
| [`backend/src/modules/notices/services/event-dispatcher.service.ts`](../../backend/src/modules/notices/services/event-dispatcher.service.ts) | Events → notifications |
| [`backend/src/modules/fees/domain/fee-math.ts`](../../backend/src/modules/fees/domain/fee-math.ts) | Pure fee arithmetic (allocation, outstanding) |
| [`backend/src/modules/grading/engine/`](../../backend/src/modules/grading/engine) | Pure grading engine |
| [`backend/src/shared/queue/`](../../backend/src/shared/queue) | Queues and `@JobHandler` |
| [`backend/src/migrations/`](../../backend/src/migrations) | The schema, change by change |
| [`backend/test/`](../../backend/test) | End-to-end tests against a real database (`*.e2e-spec.ts`) |

## Web: the files that matter most

| File | What it holds |
| --- | --- |
| [`web-2/src/proxy.ts`](../../web-2/src/proxy.ts) | Host → tree, session refresh, sign-in gates |
| [`web-2/src/lib/bff/handler.ts`](../../web-2/src/lib/bff/handler.ts), [`rules.ts`](../../web-2/src/lib/bff/rules.ts) | The `/api` forwarder, CSRF, blocked paths |
| [`web-2/src/lib/api/client.ts`](../../web-2/src/lib/api/client.ts) | `apiFetch` / `apiFetchPage` for the browser |
| [`web-2/src/lib/api/server.ts`](../../web-2/src/lib/api/server.ts) | `backendFetch` for server code and actions |
| [`web-2/src/lib/auth/`](../../web-2/src/lib/auth) | Session cookie (seal/unseal), refresh, gates (`home.ts`) |
| [`web-2/src/lib/tenancy/resolve-host.ts`](../../web-2/src/lib/tenancy/resolve-host.ts) | Which kind of host a request is |
| [`web-2/src/lib/security/security-headers.ts`](../../web-2/src/lib/security/security-headers.ts) | CSP and security headers |
| [`web-2/src/features/shell/nav/config.ts`](../../web-2/src/features/shell/nav/config.ts) | Staff sidebar |
| [`web-2/src/features/portal/`](../../web-2/src/features/portal) | Family portal, Pay online, Razorpay checkout |
| [`web-2/src/config/`](../../web-2/src/config) | App, auth, API, brand and security settings |
| [`web-2/messages/`](../../web-2/messages) | All text, English and Hindi |

## A screen and its backend, side by side

| Screen (address) | Web component | Backend endpoint(s) | Backend code |
| --- | --- | --- | --- |
| Collect fees `/dashboard/fees/collect` | `features/fees/components/collect-fees.tsx` | `POST /payments`, `GET /students`, `GET /invoices/statement/:studentId` | `modules/fees/services/payment.service.ts` |
| Events and trips `/dashboard/fees/events` | `features/fees/components/collections-screen.tsx`, `collection-detail.tsx` | `/collections/*` | `modules/collections/services/collection.service.ts` |
| Canteen counter `/dashboard/canteen` | `features/canteen/components/canteen-counter.tsx` | `/canteen/lookup`, `/canteen/sales` | `modules/canteen/services/wallet.service.ts` |
| Student directory `/dashboard/students` | `features/students/components/student-directory.tsx` | `GET /students` | `modules/students/services/student.service.ts` |
| Take attendance `/dashboard/attendance` | `features/attendance/components/` | `PUT /attendance/sections/:sectionId` | `modules/attendance/services/attendance.service.ts` |
| Parent fees `/student/fees` | `features/portal/components/child-fees.tsx`, `pay-online.tsx` | `GET /portal/children/:id/fees`, `/portal/payment-orders` | `modules/portal`, `modules/online-payments` |
| Parent canteen `/student/canteen` | `features/portal/components/child-canteen.tsx` | `/portal/children/:id/wallet`, `/portal/payment-orders/topup` | `modules/canteen`, `modules/online-payments` |
| Admin console schools `admin…/schools` | `features/platform/console/schools-screen.tsx` | `/organizations/*` | `modules/organizations/services/organization.service.ts` |
