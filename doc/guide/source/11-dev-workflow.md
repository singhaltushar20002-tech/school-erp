# 11 · Developer workflow

## One-time setup on a new machine

1. Install Docker Desktop, Git, and **Node 22** (`brew install node@22`), then
   make Node 22 the default:

   ```bash
   echo 'export PATH="/opt/homebrew/opt/node@22/bin:$PATH"' >> ~/.zshrc && source ~/.zshrc
   ```

   Node 20 does not work (the PDF library needs Node 22).
2. Clone and install:

   ```bash
   git clone https://github.com/singhaltushar20002-tech/school-erp.git
   cd school-erp
   cp .env.docker.example .env
   cd backend && npm install && cp .env.example .env.local && cd ..
   cd web-2 && npm install && cd ..
   ```

3. Start Docker, create the restricted database role, apply the schema, add
   data (see the next sections). The role is needed once per database:

   ```bash
   docker compose exec postgres psql -U postgres -d school_erp -c "CREATE ROLE school_erp_app LOGIN PASSWORD 'school_erp_app' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;"
   ```

## Every day: start and stop

Run each in its own Terminal tab from the `school-erp` folder.

```bash
docker compose up -d
```

```bash
cd backend && npm run db:migrate && npm run start:dev
```

```bash
cd web-2 && npm run dev
```

| Open | For |
| --- | --- |
| http://greenfield.localhost:3000 | The demo school (staff and parents) |
| http://admin.localhost:3000 | Admin console |
| http://localhost:3000 | Marketing site |
| http://localhost:3900/api/docs | API docs (Swagger) |
| http://localhost:8025 | Test email inbox (Mailpit) |
| http://localhost:5050 | Database browser (pgAdmin) |
| http://localhost:9001 | File storage console (MinIO) |

Stop: `Ctrl + C` in the backend and web tabs, then `docker compose stop`.

## Data

```bash
cd backend
npm run db:migrate        # apply new schema changes (after every pull / merge / branch switch)
npm run db:status         # which migrations have run
npm run db:seed:core      # platform accounts and plans
npm run seed:demo         # the Greenfield demo school (~3 min, signs everyone out)
```

Logins for the demo are in `DEMO-LOGINS.md` (kept out of git).

## Checks before you commit

```bash
cd backend && npm run lint:check && npm run format:check && npm run typecheck && npm test
```

```bash
cd web-2 && npm run typecheck && npm run lint && npm test
```

Known: under Node 22 two backend suites (`app.module.spec.ts`,
`pdf.service.spec.ts`) fail to load puppeteer in Jest. Everything else
should pass. End-to-end backend tests need Docker:
`npm run test:e2e` (they use their own `school_erp_e2e` database).

## Branches

| Branch | Use |
| --- | --- |
| `main` | Original upstream |
| `develop` | The shared, working line: merge finished work here |
| feature branches (`payments`, `backend/razorpay-integration`, …) | One per piece of work; merge into `develop` when it's done |

```bash
git fetch origin && git branch -a          # list every branch
git switch develop && git pull             # get the latest develop
git switch -c my-feature                   # start new work
git push -u origin my-feature              # share it
```

After switching or pulling, run `npm run db:migrate` before starting the
backend.

## Adding a new backend feature (checklist)

1. `backend/src/modules/<feature>/`: `entities/`, `dto/`, `repositories/`
   (extend `BaseTenantRepository`), `services/`, `controllers/`,
   `<feature>.module.ts`. Copy the shape of `modules/canteen`.
2. School data? The entity extends `OrgScopedEntity`; unique indexes
   include `orgId`.
3. A migration in `backend/src/migrations/` (`<timestamp>-<Name>.ts`)
   creating the tables **with** RLS, the `org_isolation` policy and app-role
   grants. Run `npm run db:migrate`.
4. Permission keys in `rbac/permissions.catalog.ts`; add them to system
   roles in `rbac/system-roles.seed.ts`; the migration also updates
   existing schools' system roles.
5. Controllers: `@UseGuards(JwtAuthGuard, PermissionsGuard)`,
   `@RequirePermissions(...)` on each handler, `@RequireModule(...)` if it
   belongs to a plan module. Required DTO fields need `@IsDefined()`.
6. Register the module in `app.module.ts`. A public or platform route also
   goes in the tenant-middleware `exclude` list there.
7. Writes in `ds.runInTransaction`; `AuditService.record` for anything
   people may need to trace; `DomainEventService.record` if families should
   be told.
8. New error codes: `npm run docs:error-codes`.
9. A `*.spec.ts` next to the service.
10. Refresh the table docs: `python3 doc/guide/generate-tables.py`.

## Adding a new screen (checklist)

1. `web-2/src/features/<area>/api.ts`: types + `queryOptions` / mutation
   functions using `apiFetch`.
2. `web-2/src/features/<area>/components/<screen>.tsx`: the UI (shadcn
   components from `~/components/ui`, `useTranslations`, `useSchoolFormat`).
3. `web-2/src/app/school/dashboard/<path>/page.tsx`: a thin page that
   renders it (with `generateMetadata` for the title).
4. Menu entry with its `permission` in `features/shell/nav/config.ts`.
5. Every string in `messages/en.json` **and** `messages/hi.json`.
6. `npm run typecheck && npm run lint && npm test`.

## When something breaks

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| `ERR_REQUIRE_ESM … puppeteer`, "Node.js v20" | Wrong Node version | Use Node 22 (see setup) |
| `column "…" does not exist` | Migrations not applied | `npm run db:migrate` |
| `role "school_erp_app" does not exist` | New database | Create the role (setup step 3) |
| `ECONNREFUSED …:5433` | Postgres not running | `docker compose up -d` |
| Page says "Something went wrong" | A screen threw an error | Browser console + backend terminal log |
| 403 `MODULE_NOT_IN_PLAN` | School's plan lacks the module | Admin console → school → plan or add-on |
| Signed out after a seed or deploy | Sessions reset | Sign in again |
