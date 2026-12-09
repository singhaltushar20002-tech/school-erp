# Codebase guide

How School ERP is built: where each part of the code is, how a request
travels, who the users are, and how data is stored. Read in order the first
time; afterwards jump to what you need.

| # | Doc | Read it to learn |
| --- | --- | --- |
| 01 | [System overview](01-system-overview.md) | The pieces (backend, web app, Docker services), the addresses, the main ideas |
| 02 | [Backend architecture](02-backend-architecture.md) | Folder layout, how a module is built, multi-school isolation, sign-in realms, permissions, jobs, events |
| 03 | [API request flow](03-api-request-flow.md) | Step-by-step diagrams: opening a page, a data call, sign-in, a payment, Razorpay, a PDF job; URL → module |
| 04 | [Users and roles](04-users-and-roles.md) | Platform team, school staff, parents and students; every role; the full permission matrix; plans |
| 05 | [User journeys](05-user-journeys.md) | Flowcharts: new school, a teacher's day, fees, exams, a parent, canteen, events, year end, the platform team |
| 06 | [Backend modules](06-backend-modules.md) | All 61 modules by area: what each does, its URLs, its tables |
| 07 | [Database tables](07-database-tables.md) | All 122 tables with every column, type and link (generated) |
| 08 | [How data is saved](08-how-data-is-saved.md) | Repositories, transactions, row-level security, migrations, money, soft delete, audit, files |
| 09 | [Frontend architecture](09-frontend-architecture.md) | web-2: host routing, BFF, sessions, feature folders, menus, translations |
| 10 | [Code map](10-code-map.md) | "I want to change X" → the exact files, backend and web |
| 11 | [Developer workflow](11-dev-workflow.md) | Setup, start/stop, data, checks, branches, checklists for new features and screens, troubleshooting |

## Other docs in `doc/`

| Doc | What |
| --- | --- |
| [`prd.md`](../prd.md) | The product requirements: what every feature should do |
| [`online-payments.md`](../online-payments.md) | Online payments, events and trips, canteen wallets, Razorpay |
| [`domains-and-routing.md`](../domains-and-routing.md) | Subdomains, custom domains, Google sign-in across hosts |
| [`error-codes.md`](../error-codes.md) | Every API error code (generated) |
| [`operations.md`](../operations.md) | Monitoring, backups and restore, onboarding a pilot school |
| [`release-checklist.md`](../release-checklist.md) | What must pass before a release |
| [`db-schema.md`](../db-schema.md), [`db/`](../db) | The original database design notes |

## Keeping these docs current

- **07 · Database tables** is generated. After changing an entity, run
  `python3 doc/guide/generate-tables.py`.
- The permission matrix in **04** and the module list in **06** reflect the
  code on the date they were written; update them when you add roles,
  permission keys or modules.
- Diagrams are [Mermaid](https://mermaid.js.org): GitHub, VS Code (with a
  Mermaid extension) and most Markdown viewers draw them.
