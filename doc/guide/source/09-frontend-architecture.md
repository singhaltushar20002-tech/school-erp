# 09 · Frontend architecture (web-2)

The web app is [`web-2/`](../../web-2): Next.js 16 (App Router), React 19
with the React Compiler, Tailwind CSS v4, shadcn/Base UI components,
TanStack Query for data, next-intl for English and Hindi. It runs on port
3000 and serves **every** address: marketing site, every school, the admin
console.

> The older `frontend/` and `web/` folders are not used. Work only in `web-2/`.
> This Next.js version differs from older ones: middleware is
> `src/proxy.ts`, and the guides are in `web-2/node_modules/next/dist/docs/`.

## Folder layout

```
web-2/
├── messages/en.json, hi.json   every piece of text the UI shows (keys, not literals)
├── src/
│   ├── proxy.ts                 runs first on every request: host → tree, session refresh, gates
│   ├── app/                     routes (pages) per host
│   │   ├── site/                marketing site (localhost)
│   │   ├── school/              a school's address
│   │   │   ├── (auth)/          login, forgot/reset/change password, verify email
│   │   │   ├── onboarding/      new-school checklist
│   │   │   ├── dashboard/       staff screens (students, fees, exams, canteen, …)
│   │   │   └── student/         family portal (fees, canteen, results, …)
│   │   ├── admin/               admin console (admin.localhost)
│   │   └── api/[...path]/       the BFF: forwards /api/* to the backend
│   ├── features/<area>/         the real screens and their API calls (see below)
│   ├── components/              shared UI: ui/ (shadcn), layouts/, forms/, brand/
│   ├── lib/                     api clients, auth/session, BFF, tenancy, security, format
│   ├── config/                  app, auth, api, brand, security, site settings (from env)
│   ├── i18n/                    next-intl setup; a test that every Hindi string exists
│   └── hooks/                   small shared hooks
└── e2e/                         Playwright tests
```

## How an address becomes a page

```mermaid
flowchart LR
    R[Request<br/>greenfield.localhost:3000/dashboard/fees] --> P[proxy.ts]
    P --> H{resolveHost}
    H -- localhost --> S["/site … marketing"]
    H -- admin.* --> A["/admin … console"]
    H -- school subdomain or custom domain --> SC["/school … school"]
    H -- unknown school --> U["/unknown-school"]
    SC --> G{gates<br/>lib/auth/home.ts}
    G -- not signed in --> L["/login"]
    G -- must change password --> CP["/change-password"]
    G -- onboarding not done --> O["/onboarding"]
    G -- parent or student --> ST["/student"]
    G -- staff --> D["/dashboard/fees"]
```

The browser URL never shows `/school` or `/admin`: the proxy rewrites
internally, and those prefixes can't be opened directly.

## A feature folder

Each product area lives in `src/features/<area>/`. Pages in `app/` are thin:
they render a component from here.

```
features/fees/
├── api.ts                   types + query/mutation functions for /api/fees, /payments, …
├── collections-api.ts       events and trips
└── components/
    ├── collect-fees.tsx     the Collect fees screen
    ├── collection-log.tsx   Payments screen
    ├── dues-report.tsx
    ├── collections-screen.tsx / collection-detail.tsx
    └── fee-setup.tsx
```

```ts
// features/<area>/api.ts: the pattern every area uses
export const walletQuery = (studentId: string) =>
  queryOptions({
    queryKey: ["canteen", "wallet", studentId],
    queryFn: ({ signal }) => apiFetch<WalletStatement>(`/canteen/wallets/${studentId}`, { signal }),
  })

export const sell = (body: Sale, idempotencyKey: string) =>
  apiFetch("/canteen/sales", { method: "POST", body, headers: { "idempotency-key": idempotencyKey } })
```

```tsx
// in a component
const wallet = useQuery(walletQuery(studentId))                // read + cache
const charge = useMutation({ mutationFn: () => sell(...), onSuccess: () => queryClient.invalidateQueries(...) })
```

## Feature areas

| Folder | Screens |
| --- | --- |
| `academics` | Sessions, classes, sections, subjects, curriculum, teachers |
| `students`, `guardians`, `enquiries`, `promotions`, `imports`, `certificates` | Student directory and profile, admissions, guardians, imports, promotions, ID cards and certificates |
| `staff`, `staff-attendance`, `payroll`, `leaves` | Staff directory, staff attendance and leave, payroll |
| `attendance`, `homework`, `timetable`, `calendar`, `transport`, `library` | Daily school life |
| `exams` | Exams, mark entry, results, report cards |
| `fees`, `finance` | Fee setup, collect fees, invoices, payments, dues, events and trips, expenses, ledger |
| `canteen` | Counter, wallets, menu |
| `portal` | The whole family portal (`/student/*`), including Pay online, events, canteen and Razorpay checkout |
| `notices`, `notifications`, `communication` | Notice board, the notification bell, message templates, delivery log |
| `dashboard`, `exports` | Role dashboards, export buttons |
| `settings`, `access`, `account` | School settings, roles and permissions, my account |
| `onboarding`, `signup`, `auth` | New-school setup, sign-up, sign-in and password screens |
| `platform`, `admin` | Admin console screens (schools, plans, platform team, audit) |
| `shell` | Sidebar, top bar, menu config ([`shell/nav/config.ts`](../../web-2/src/features/shell/nav/config.ts)), pager |
| `marketing`, `school-site` | Marketing site, a school's public home page |

## Sessions and security (web side)

- Tokens are kept in an **encrypted, HTTP-only cookie** (`school_erp_session`
  on school addresses, `school_erp_admin` on the admin console), one per
  address. Browser JavaScript never sees a token.
- All data calls go to the same address (`/api/...`), and the BFF adds the
  token and the school. State-changing calls need the
  `x-requested-with: school-erp` header (CSRF protection);
  [`lib/api/client.ts`](../../web-2/src/lib/api/client.ts) adds it.
- Security headers and the Content-Security-Policy are built in
  [`lib/security/security-headers.ts`](../../web-2/src/lib/security/security-headers.ts).
  Razorpay's origins are the only outside ones allowed.

## Menus and permissions

The sidebar is [`features/shell/nav/config.ts`](../../web-2/src/features/shell/nav/config.ts):
every item has a `permission`, and items the user can't use are hidden.
Inside a screen, wrap actions in `<Can permission="fees:collect">…</Can>`.
The backend checks again; hiding is only for convenience.

The portal tabs are [`features/portal/portal-nav.ts`](../../web-2/src/features/portal/portal-nav.ts).

## Text and languages

- Every visible string is a key in `messages/en.json` with its Hindi in
  `messages/hi.json`; components call `useTranslations("area.screen")`.
- Lint refuses plain text in JSX. A test fails if a Hindi string is missing
  or left in English (except deliberate ones like "UPI").
- Money, dates and numbers go through `useSchoolFormat()` (the school's
  currency, date format and Indian digit grouping).

## Commands

```bash
npm run dev         # http://localhost:3000 (school: http://greenfield.localhost:3000)
npm run typecheck   # tsc
npm run lint        # eslint
npm test            # vitest unit tests
npm run test:e2e    # Playwright
```
