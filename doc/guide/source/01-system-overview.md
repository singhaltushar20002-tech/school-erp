# 01 · System overview

School ERP is a multi-school (multi-tenant) SaaS: one deployment serves many
schools. Each school gets its own web address, its own users and its own
data, and a platform team runs all schools from an admin console.

## The pieces

```mermaid
flowchart LR
    subgraph Browser
        P[Parent / student<br/>portal]
        S[School staff<br/>dashboard]
        A[Platform team<br/>admin console]
        M[Visitors<br/>marketing site]
    end

    subgraph WEB["web-2 · Next.js (port 3000)"]
        PX[proxy.ts<br/>which host is this?]
        UI[Pages + React UI]
        BFF["/api/* BFF<br/>adds token + school"]
    end

    subgraph API["backend · NestJS (port 3900)"]
        MW[Tenant middleware<br/>which school?]
        G[Guards<br/>who, what may they do?]
        C[Controllers → Services → Repositories]
        Q[Background jobs<br/>+ schedulers]
    end

    subgraph DATA[Docker services]
        PG[(PostgreSQL 5433<br/>all data)]
        R[(Redis 6380<br/>job queues)]
        MN[(MinIO 9000<br/>files)]
        MP[Mailpit 8025<br/>test inbox]
    end

    RZ[Razorpay<br/>payments]

    P & S & A & M --> PX --> UI
    UI --> BFF --> MW --> G --> C
    C --> PG
    C --> Q --> R
    C --> MN
    Q --> MP
    BFF -. checkout .-> RZ
    RZ -. webhook .-> C
```

| Piece | Folder | What it is |
| --- | --- | --- |
| Backend API | [`backend/`](../../backend) | NestJS 11 + TypeORM + PostgreSQL. All business rules live here. |
| Web app | [`web-2/`](../../web-2) | Next.js 16 (App Router), React 19, Tailwind, TanStack Query. The only frontend in use. |
| Docker services | [`docker-compose.yml`](../../docker-compose.yml) | Postgres, Redis, MinIO (S3-style file storage), Mailpit (fake email inbox), pgAdmin, RedisInsight. |
| Product docs | [`doc/`](..) | The PRD (`prd.md`), DB designs, routing, operations, payments. |
| Old apps (not used) | `frontend/`, `web/` | The original frontend and marketing site. Kept for reference; nothing runs them. |

## One app, many addresses

The web app decides what to show from the **address (host)** you open.
Locally, `*.localhost` stands in for the real domain.

| Address (local) | What it shows | Who signs in |
| --- | --- | --- |
| `localhost:3000` | Marketing site: pricing, sign-up | Visitors |
| `greenfield.localhost:3000` | One school: staff dashboard and the parent/student portal | School staff, parents, students |
| `admin.localhost:3000` | Platform admin console | Platform team |
| a school's own domain, e.g. `erp.myschool.in` | Same as the school subdomain | Same |

In production these become `yourdomain.in`, `greenfield.yourdomain.in`,
`admin.yourdomain.in`. See [`doc/domains-and-routing.md`](../domains-and-routing.md).

## Main ideas, in one line each

- **Tenant = school.** A school is an `organizations` row; almost every
  other table has `org_id`, and the database itself refuses to show one
  school's rows to another (row-level security).
- **Users are global.** One person has one account and can belong to
  several schools (`memberships`), with different roles in each.
- **Two kinds of sign-in.** Platform staff sign in to the admin console;
  school people sign in to their school. Tokens never mix.
- **Permissions, not role names.** Every action needs a permission key
  like `fees:collect`; roles are bundles of keys a school can edit.
- **Plans switch features on.** Free / Basic / Standard / Premium decide
  which modules a school may use and how many students it may have.
- **Slow work goes to jobs.** PDFs, imports, exports and emails run in the
  background (Redis queues) so requests stay fast.
- **Events become notifications.** "Payment received", "results out",
  "fees due" are recorded as events and turned into in-app and email
  notifications by a scheduler every minute.

## Where to go next

- How the backend is built → [02 · Backend architecture](02-backend-architecture.md)
- How one request travels → [03 · API request flow](03-api-request-flow.md)
- Who the users are → [04 · Users and roles](04-users-and-roles.md)
