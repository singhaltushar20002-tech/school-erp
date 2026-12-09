# 07 · Database tables

Every table in the PostgreSQL database, grouped by the backend module that
owns it, with its columns. (In MongoDB terms these are the "collections";
here they are SQL tables.)

How rows get written, money is stored, and deletes work is explained in
[08 · How data is saved](08-how-data-is-saved.md).

**Reading the tables below**

- **Type**: the PostgreSQL column type. `uuid` ids everywhere;
  `bigint (money, paise)` is an amount in paise (₹1 = 100);
  `jsonb` holds structured data; `[]` is an array column.
- **Null?**: "yes" means the column may be empty.
- **Links to**: the table a foreign key points at.
- Every school-data table also has `org_id`, the school it belongs to.
- The "real" schema is the migrations in
  [`backend/src/migrations`](../../backend/src/migrations); this page is
  generated from the entity classes for reading.

To refresh this page after changing an entity:

```bash
python3 doc/guide/generate-tables.py
```

<!-- Generated from the entity files by doc/guide/generate-tables.py. Do not edit by hand: run the script again after changing an entity. -->

**122 tables** in 52 modules. "School data" tables carry `org_id` and are protected by row-level security (each school only sees its own rows); "platform" tables are shared by the whole service.

Jump to a module: [academic-years](#academic-years) · [attendance](#attendance) · [audit](#audit) · [auth](#auth) · [calendar](#calendar) · [canteen](#canteen) · [certificates](#certificates) · [class-curriculum](#class-curriculum) · [classes](#classes) · [collections](#collections) · [departments](#departments) · [designations](#designations) · [domain-events](#domain-events) · [employees](#employees) · [enquiries](#enquiries) · [enrollments](#enrollments) · [exams](#exams) · [fees](#fees) · [files](#files) · [geo](#geo) · [grading](#grading) · [guardians](#guardians) · [holidays](#holidays) · [homework](#homework) · [idempotency](#idempotency) · [imports](#imports) · [jobs](#jobs) · [library](#library) · [memberships](#memberships) · [notices](#notices) · [notifications](#notifications) · [numbering](#numbering) · [online-payments](#online-payments) · [organizations](#organizations) · [payroll](#payroll) · [plans](#plans) · [promotions](#promotions) · [rbac](#rbac) · [rooms](#rooms) · [sections](#sections) · [settings](#settings) · [shifts](#shifts) · [signup](#signup) · [staff-attendance](#staff-attendance) · [students](#students) · [subject-groups](#subject-groups) · [subjects](#subjects) · [teaching](#teaching) · [terms](#terms) · [timetable](#timetable) · [transport](#transport) · [users](#users)

## academic-years

### `academic_years`

School data (has `org_id`, row-level security). Entity `AcademicYear` in [`backend/src/modules/academic-years/entities/academic-year.entity.ts`](../../../backend/src/modules/academic-years/entities/academic-year.entity.ts).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `code` | varchar | yes |  |
| `start_date` | date | yes |  |
| `end_date` | date | yes |  |
| `is_current` | boolean |  |  |
| `is_active` | boolean |  |  |
| `description` | text | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |
| `deleted_at` | timestamp (soft delete) |  |  |

## attendance

### `attendance_corrections`

School data (has `org_id`, row-level security). Entity `AttendanceCorrection` in [`backend/src/modules/attendance/entities/attendance-correction.entity.ts`](../../../backend/src/modules/attendance/entities/attendance-correction.entity.ts).

> A change to a submitted record (PRD 6.7 corrections): the original status, the new one, who, when and why. Never edited or deleted.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `record_id` | uuid |  | `attendance_records` |
| `old_status` | varchar |  |  |
| `new_status` | varchar |  |  |
| `reason` | text |  |  |
| `source` | varchar |  |  |
| `changed_by` | uuid | yes |  |
| `changed_at` | timestamp (set on insert) |  |  |

### `attendance_records`

School data (has `org_id`, row-level security). Entity `AttendanceRecord` in [`backend/src/modules/attendance/entities/attendance-record.entity.ts`](../../../backend/src/modules/attendance/entities/attendance-record.entity.ts).

> One student's status in a register.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `register_id` | uuid |  | `attendance_registers` |
| `enrollment_id` | uuid |  | `student_enrollments` |
| `status_code` | varchar |  |  |
| `remark` | varchar | yes |  |
| `updated_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `attendance_registers`

School data (has `org_id`, row-level security). Entity `AttendanceRegister` in [`backend/src/modules/attendance/entities/attendance-register.entity.ts`](../../../backend/src/modules/attendance/entities/attendance-register.entity.ts).

> One section's attendance for one day (or one period of it, in period mode). It exists once submitted; its records hold every student's status.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `section_id` | uuid |  | `sections` |
| `date` | date |  |  |
| `period_id` | uuid | yes | `periods` |
| `taken_by` | uuid | yes |  |
| `submitted_at` | timestamptz |  |  |
| `client_request_id` | varchar | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `attendance_statuses`

School data (has `org_id`, row-level security). Entity `AttendanceStatus` in [`backend/src/modules/attendance/entities/attendance-status.entity.ts`](../../../backend/src/modules/attendance/entities/attendance-status.entity.ts).

> A school's own attendance status (PRD 6.7 "custom statuses"), e.g. "Sick". `countsAs` folds it into the counts and percentages. The five system statuses are code-defined (`SYSTEM_STATUSES`) and not stored.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `code` | varchar |  |  |
| `label_en` | varchar |  |  |
| `label_bn` | varchar |  |  |
| `counts_as` | varchar |  |  |
| `symbol` | varchar |  |  |
| `sort_order` | int |  |  |
| `is_active` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `student_leave_requests`

School data (has `org_id`, row-level security). Entity `StudentLeaveRequest` in [`backend/src/modules/attendance/entities/student-leave-request.entity.ts`](../../../backend/src/modules/attendance/entities/student-leave-request.entity.ts).

> A guardian's request for a student's leave (PRD 6.7), approved or rejected by the class teacher. Approved days show as Leave in the registers.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `enrollment_id` | uuid |  | `student_enrollments` |
| `student_id` | uuid |  | `students` |
| `from_date` | date |  |  |
| `to_date` | date |  |  |
| `reason` | text |  |  |
| `attachment_file_id` | uuid | yes |  |
| `status` | varchar |  |  |
| `applied_by_user_id` | uuid | yes |  |
| `decided_by` | uuid | yes |  |
| `decided_at` | timestamptz | yes |  |
| `decision_note` | text | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## audit

### `audit_logs`

School data (has `org_id`, row-level security). Entity `AuditLog` in [`backend/src/modules/audit/entities/audit-log.entity.ts`](../../../backend/src/modules/audit/entities/audit-log.entity.ts).

> Append-only record of a security-relevant action inside one school: sign-ins, permission and role changes, and later financial records, mark changes, attendance corrections and exports (PRD 6.3, 8.1). The app role may only SELECT and INSERT here, so rows can't be edited or removed from the app. Actor and entity ids are plain columns (no foreign keys), so a row outlives the user or record it mentions; it goes only with its school.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `actor_user_id` | uuid | yes |  |
| `actor_type` | varchar |  |  |
| `action` | varchar |  |  |
| `entity_type` | varchar | yes |  |
| `entity_id` | varchar | yes |  |
| `before` | jsonb | yes |  |
| `after` | jsonb | yes |  |
| `ip` | varchar | yes |  |
| `user_agent` | varchar | yes |  |
| `request_id` | varchar | yes |  |
| `impersonator_id` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `seq` | bigint |  |  |

### `platform_audit_logs`

Platform table (shared by all schools). Entity `PlatformAuditLog` in [`backend/src/modules/audit/entities/platform-audit-log.entity.ts`](../../../backend/src/modules/audit/entities/platform-audit-log.entity.ts).

> The platform's audit log: platform-admin actions (schools, plans, memberships) and sign-in events of the platform realm, which happen before any school is involved. Same shape as `audit_logs`; `org_id` names the school concerned, if any, without a foreign key so the row survives the school's deletion. Root connection only: no RLS, no app-role grant.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid | yes | `organizations` |
| `id` | uuid (primary key) |  |  |
| `actor_user_id` | uuid | yes |  |
| `actor_type` | varchar |  |  |
| `action` | varchar |  |  |
| `entity_type` | varchar | yes |  |
| `entity_id` | varchar | yes |  |
| `before` | jsonb | yes |  |
| `after` | jsonb | yes |  |
| `ip` | varchar | yes |  |
| `user_agent` | varchar | yes |  |
| `request_id` | varchar | yes |  |
| `impersonator_id` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `seq` | bigint |  |  |

## auth

### `auth_tokens`

Platform table (shared by all schools). Entity `AuthToken` in [`backend/src/modules/auth/entities/auth-token.entity.ts`](../../../backend/src/modules/auth/entities/auth-token.entity.ts).

> One-time auth token for a (global) user — email verification, password reset, org activation or cross-host sign-in, distinguished by {@link type}. `orgId` is the organization that may redeem the token: null for platform tokens, set for tokens redeemed inside a school (including handoff codes the platform issues for a school), so each realm only redeems its own. The raw token is never stored, only its sha256 hash. Single-use (`usedAt`) and time-limited (`expiresAt`).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `id` | uuid (primary key) |  |  |
| `user_id` | uuid |  |  |
| `org_id` | uuid | yes | `organizations` |
| `token_hash` | varchar |  |  |
| `type` | varchar |  |  |
| `expires_at` | timestamptz |  |  |
| `used_at` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |

### `oauth_states`

Platform table (shared by all schools). Entity `OAuthState` in [`backend/src/modules/auth/entities/oauth-state.entity.ts`](../../../backend/src/modules/auth/entities/oauth-state.entity.ts).

> One Google sign-in in flight (doc/domains-and-routing.md 5a): single use, 10 minutes. Holds the PKCE verifier and nonce, where to return and for which school; `user_id` binds a `link` to the signed-in account. Only the state's hash is stored. Root connection only.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `id` | uuid (primary key) |  |  |
| `state_hash` | varchar |  |  |
| `code_verifier` | varchar |  |  |
| `nonce` | varchar |  |  |
| `return_host` | varchar |  |  |
| `org_id` | uuid | yes | `organizations` |
| `next` | varchar |  |  |
| `intent` | varchar |  |  |
| `user_id` | uuid | yes |  |
| `expires_at` | timestamptz |  |  |
| `used_at` | timestamptz | yes |  |

### `user_identities`

Platform table (shared by all schools). Entity `UserIdentity` in [`backend/src/modules/auth/entities/user-identity.entity.ts`](../../../backend/src/modules/auth/entities/user-identity.entity.ts).

> An external identity linked to a global account (Google sign-in, doc/domains-and-routing.md 5a). Only the provider's subject id and email are kept, never its tokens. Identity data: root connection only, no RLS, no app-role grant.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `id` | uuid (primary key) |  |  |
| `user_id` | uuid |  | `users` |
| `provider` | varchar |  |  |
| `subject` | varchar |  |  |
| `email` | varchar | yes |  |
| `linked_at` | timestamptz |  |  |
| `last_used_at` | timestamptz | yes |  |

### `user_sessions`

Platform table (shared by all schools). Entity `UserSession` in [`backend/src/modules/auth/entities/user-session.entity.ts`](../../../backend/src/modules/auth/entities/user-session.entity.ts).

> One refresh token. A sign-in starts a family; every refresh revokes the current row and adds the next one to the same family. Presenting a revoked token means it was stolen or replayed, so the whole family is revoked. Access tokens carry the family id as `sid`, so revoking a family also ends its access tokens (within the strategies' cache window).  * `orgId` is the school the session belongs to (null for the platform); a session is only refreshable there.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `id` | uuid (primary key) |  |  |
| `user_id` | uuid |  | `users` |
| `org_id` | uuid | yes | `organizations` |
| `refresh_hash` | char |  |  |
| `family_id` | uuid |  |  |
| `user_agent` | varchar | yes |  |
| `ip` | varchar | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `last_used_at` | timestamptz |  |  |
| `expires_at` | timestamptz |  |  |
| `revoked_at` | timestamptz | yes |  |

## calendar

### `school_events`

School data (has `org_id`, row-level security). Entity `SchoolEvent` in [`backend/src/modules/calendar/entities/school-event.entity.ts`](../../../backend/src/modules/calendar/entities/school-event.entity.ts).

> Something on the term calendar that isn't a holiday or an exam: a parent-teacher meeting, annual day, sports day, a staff meeting. For the whole school or some classes; staff-only events stay off the portal.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `title` | varchar |  |  |
| `description` | text | yes |  |
| `kind` | varchar |  |  |
| `date_from` | date |  |  |
| `date_to` | date |  |  |
| `class_ids` | uuid[] |  |  |
| `for_parents` | boolean |  |  |
| `created_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## canteen

### `canteen_items`

School data (has `org_id`, row-level security). Entity `CanteenItem` in [`backend/src/modules/canteen/entities/canteen.entity.ts`](../../../backend/src/modules/canteen/entities/canteen.entity.ts).

> The canteen's menu: quick buttons at the counter.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `price` | bigint (money, paise) |  |  |
| `is_active` | boolean |  |  |
| `sort_order` | int |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `wallet_transactions`

School data (has `org_id`, row-level security). Entity `WalletTransaction` in [`backend/src/modules/canteen/entities/canteen.entity.ts`](../../../backend/src/modules/canteen/entities/canteen.entity.ts).

> One change to a wallet. Never edited: a mistake is reversed.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `wallet_id` | uuid |  | `wallets` |
| `student_id` | uuid |  |  |
| `kind` | varchar |  |  |
| `amount` | bigint (money, paise) |  |  |
| `balance_after` | bigint (money, paise) |  |  |
| `description` | varchar |  |  |
| `channel` | varchar | yes |  |
| `reference` | varchar | yes |  |
| `reverses_id` | uuid | yes |  |
| `business_date` | date |  |  |
| `created_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |

### `wallets`

School data (has `org_id`, row-level security). Entity `Wallet` in [`backend/src/modules/canteen/entities/canteen.entity.ts`](../../../backend/src/modules/canteen/entities/canteen.entity.ts).

> A student's canteen credit (Phase 3 of doc/online-payments.md). Families top it up; the canteen charges it. The balance never goes below zero and every change is a `wallet_transactions` row with the balance after.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `student_id` | uuid |  | `students` |
| `balance` | bigint (money, paise) |  |  |
| `daily_limit` | bigint (money, paise) | yes |  |
| `status` | varchar |  |  |
| `low_alert_at` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## certificates

### `certificates`

School data (has `org_id`, row-level security). Entity `Certificate` in [`backend/src/modules/certificates/entities/certificate.entity.ts`](../../../backend/src/modules/certificates/entities/certificate.entity.ts).

> A TC, testimonial, character or study certificate (PRD 6.6). Its serial comes from `numbering.certificate`; the QR code holds `verify_token`, which `GET /public/certificates/verify/:token` answers from any host.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `student_id` | uuid |  | `students` |
| `type` | varchar |  |  |
| `serial` | varchar |  |  |
| `issued_at` | timestamptz |  |  |
| `issued_by` | uuid | yes |  |
| `data` | jsonb |  |  |
| `status` | varchar |  |  |
| `revoke_reason` | text | yes |  |
| `revoked_at` | timestamptz | yes |  |
| `revoked_by` | uuid | yes |  |
| `verify_token` | varchar |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## class-curriculum

### `class_subject_components`

School data (has `org_id`, row-level security). Entity `ClassSubjectComponent` in [`backend/src/modules/class-curriculum/entities/class-subject-component.entity.ts`](../../../backend/src/modules/class-curriculum/entities/class-subject-component.entity.ts).

> One assessed part of a class subject, with its own full and pass marks.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `class_subject_id` | uuid |  | `class_subjects` |
| `component` | varchar |  |  |
| `full_marks` | int |  |  |
| `pass_marks` | int | yes |  |
| `sort_order` | int |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `class_subject_groups`

School data (has `org_id`, row-level security). Entity `ClassSubjectGroup` in [`backend/src/modules/class-curriculum/entities/class-subject-group.entity.ts`](../../../backend/src/modules/class-curriculum/entities/class-subject-group.entity.ts).

> A subject group made available to a class in a given academic year.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `class_id` | uuid |  | `classes` |
| `subject_group_id` | uuid |  | `subject_groups` |
| `academic_year_id` | uuid |  | `academic_years` |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `class_subjects`

School data (has `org_id`, row-level security). Entity `ClassSubject` in [`backend/src/modules/class-curriculum/entities/class-subject.entity.ts`](../../../backend/src/modules/class-curriculum/entities/class-subject.entity.ts).

> A subject offered to a class in a given academic year.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `class_id` | uuid |  | `classes` |
| `subject_id` | uuid |  | `subjects` |
| `academic_year_id` | uuid |  | `academic_years` |
| `subject_type` | varchar |  |  |
| `subject_group_id` | uuid | yes | `subject_groups` |
| `weekly_classes` | int | yes |  |
| `pass_marks` | int | yes |  |
| `full_marks` | int | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## classes

### `classes`

School data (has `org_id`, row-level security). Entity `Class` in [`backend/src/modules/classes/entities/class.entity.ts`](../../../backend/src/modules/classes/entities/class.entity.ts).

> A permanent class (grade); its sections are per session.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `code` | varchar | yes |  |
| `level` | int | yes |  |
| `description` | text | yes |  |
| `is_active` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## collections

### `collection_members`

School data (has `org_id`, row-level security). Entity `CollectionMember` in [`backend/src/modules/collections/entities/collection.entity.ts`](../../../backend/src/modules/collections/entities/collection.entity.ts).

> One student of a collection's audience and where they stand.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `collection_id` | uuid |  | `collections` |
| `student_id` | uuid |  | `students` |
| `enrollment_id` | uuid | yes |  |
| `status` | varchar |  |  |
| `invoice_id` | uuid | yes | `invoices` |
| `responded_by` | uuid | yes |  |
| `responded_at` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `collections`

School data (has `org_id`, row-level security). Entity `Collection` in [`backend/src/modules/collections/entities/collection.entity.ts`](../../../backend/src/modules/collections/entities/collection.entity.ts).

> Money for something beyond the regular fee (Phase 2 of doc/online-payments.md): a trip, an event, an activity. Opening it bills the chosen sections through ordinary ad hoc invoices, so counter collection, online payment, receipts and reminders all work unchanged.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `title` | varchar |  |  |
| `description` | text | yes |  |
| `amount` | bigint (money, paise) |  |  |
| `due_date` | date |  |  |
| `mode` | varchar |  |  |
| `status` | varchar |  |  |
| `section_ids` | uuid[] |  |  |
| `created_by` | uuid | yes |  |
| `opened_at` | timestamptz | yes |  |
| `closed_at` | timestamptz | yes |  |
| `cancelled_at` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## departments

### `departments`

School data (has `org_id`, row-level security). Entity `Department` in [`backend/src/modules/departments/entities/department.entity.ts`](../../../backend/src/modules/departments/entities/department.entity.ts).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `code` | varchar | yes |  |
| `description` | text | yes |  |
| `is_active` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## designations

### `designations`

School data (has `org_id`, row-level security). Entity `Designation` in [`backend/src/modules/designations/entities/designation.entity.ts`](../../../backend/src/modules/designations/entities/designation.entity.ts).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `title` | varchar |  |  |
| `description` | text | yes |  |
| `default_role_id` | uuid | yes | `roles` |
| `is_active` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## domain-events

### `domain_events`

School data (has `org_id`, row-level security). Entity `DomainEvent` in [`backend/src/modules/domain-events/entities/domain-event.entity.ts`](../../../backend/src/modules/domain-events/entities/domain-event.entity.ts).

> Something that happened in a school, written in the same transaction as the change (an outbox): later jobs act on it, such as the Phase 1b absentee alerts reading `attendance.submitted`. Nothing reads them yet.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `type` | varchar |  |  |
| `payload` | jsonb |  |  |
| `occurred_at` | timestamp (set on insert) |  |  |
| `processed_at` | timestamptz | yes |  |

## employees

### `employees`

School data (has `org_id`, row-level security). Entity `Employee` in [`backend/src/modules/employees/entities/employee.entity.ts`](../../../backend/src/modules/employees/entities/employee.entity.ts).

> A staff directory entry (PRD 6.4), linked to the person's school membership through `user_id` once they are invited.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `employee_number` | varchar |  |  |
| `first_name` | varchar |  |  |
| `last_name` | varchar |  |  |
| `name_bn` | varchar | yes |  |
| `nid` | text (encrypted) | yes |  |
| `photo_file_id` | uuid | yes | `files` |
| `email` | varchar | yes |  |
| `phone` | varchar | yes |  |
| `gender` | varchar | yes |  |
| `dob` | date | yes |  |
| `address` | text | yes |  |
| `joining_date` | date | yes |  |
| `qualification` | varchar | yes |  |
| `status` | varchar |  |  |
| `employment_type` | varchar | yes |  |
| `department_id` | uuid | yes | `departments` |
| `designation_id` | uuid | yes | `designations` |
| `user_id` | uuid | yes | `users` |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |
| `deleted_at` | timestamp (soft delete) |  |  |

## enquiries

### `enquiries`

School data (has `org_id`, row-level security). Entity `Enquiry` in [`backend/src/modules/enquiries/entities/enquiry.entity.ts`](../../../backend/src/modules/enquiries/entities/enquiry.entity.ts).

> An admission enquiry from a family, followed up through visits until the child is admitted (then it points at the new student) or the family is lost.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `student_name` | varchar |  |  |
| `date_of_birth` | date | yes |  |
| `gender` | varchar | yes |  |
| `class_id` | uuid | yes |  |
| `guardian_name` | varchar |  |  |
| `phone` | varchar |  |  |
| `email` | varchar | yes |  |
| `previous_school` | varchar | yes |  |
| `source` | varchar |  |  |
| `stage` | varchar |  |  |
| `notes` | text | yes |  |
| `follow_up_on` | date | yes |  |
| `lost_reason` | text | yes |  |
| `admitted_student_id` | uuid | yes |  |
| `created_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## enrollments

### `enrollment_changes`

School data (has `org_id`, row-level security). Entity `EnrollmentChange` in [`backend/src/modules/enrollments/entities/enrollment-change.entity.ts`](../../../backend/src/modules/enrollments/entities/enrollment-change.entity.ts).

> A transfer between sections (or shifts) of the same class (PRD 6.6).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `enrollment_id` | uuid |  | `student_enrollments` |
| `from_section_id` | uuid |  | `sections` |
| `to_section_id` | uuid |  | `sections` |
| `from_roll_no` | varchar | yes |  |
| `reason` | text | yes |  |
| `effective_date` | date |  |  |
| `changed_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |

### `student_enrollments`

School data (has `org_id`, row-level security). Entity `StudentEnrollment` in [`backend/src/modules/enrollments/entities/student-enrollment.entity.ts`](../../../backend/src/modules/enrollments/entities/student-enrollment.entity.ts).

> A student's placement (class + section) for one academic year.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `student_id` | uuid |  | `students` |
| `academic_year_id` | uuid |  | `academic_years` |
| `class_id` | uuid |  | `classes` |
| `section_id` | uuid |  | `sections` |
| `subject_group_id` | uuid | yes | `subject_groups` |
| `roll_no` | varchar | yes |  |
| `status` | varchar |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `student_subjects`

School data (has `org_id`, row-level security). Entity `StudentSubject` in [`backend/src/modules/enrollments/entities/student-subject.entity.ts`](../../../backend/src/modules/enrollments/entities/student-subject.entity.ts).

> A subject (optional, 4th or elective) chosen by an enrolled student.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `student_enrollment_id` | uuid |  | `student_enrollments` |
| `subject_id` | uuid |  | `subjects` |
| `is_fourth_subject` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |

## exams

### `exam_subject_components`

School data (has `org_id`, row-level security). Entity `ExamSubjectComponent` in [`backend/src/modules/exams/entities/exam-subject-component.entity.ts`](../../../backend/src/modules/exams/entities/exam-subject-component.entity.ts).

> One assessed part of an exam subject (CQ, MCQ, practical, …).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `exam_subject_id` | uuid |  | `exam_subjects` |
| `component` | varchar |  |  |
| `full_marks` | int |  |  |
| `pass_marks` | int | yes |  |
| `sort_order` | int |  |  |

### `exam_subjects`

School data (has `org_id`, row-level security). Entity `ExamSubject` in [`backend/src/modules/exams/entities/exam-subject.entity.ts`](../../../backend/src/modules/exams/entities/exam-subject.entity.ts).

> A class subject sat in an exam, with this exam's full and pass marks. Copied from the class subject when attached; editable until marks exist.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `exam_id` | uuid |  | `exams` |
| `class_subject_id` | uuid |  | `class_subjects` |
| `class_id` | uuid |  |  |
| `full_marks` | int |  |  |
| `pass_marks` | int | yes |  |
| `sort_order` | int |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `exam_types`

School data (has `org_id`, row-level security). Entity `ExamType` in [`backend/src/modules/exams/entities/exam-type.entity.ts`](../../../backend/src/modules/exams/entities/exam-type.entity.ts).

> A kind of exam (class test, half-yearly, annual, …) with its usual weight.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `default_weight` | numeric |  |  |
| `sort_order` | int |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `exams`

School data (has `org_id`, row-level security). Entity `Exam` in [`backend/src/modules/exams/entities/exam.entity.ts`](../../../backend/src/modules/exams/entities/exam.entity.ts).

> An exam of a session (PRD 6.9), sat by the classes of its subjects.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `academic_year_id` | uuid |  | `academic_years` |
| `term_id` | uuid | yes | `terms` |
| `exam_type_id` | uuid | yes | `exam_types` |
| `name` | varchar |  |  |
| `weight` | numeric |  |  |
| `start_date` | date | yes |  |
| `end_date` | date | yes |  |
| `status` | varchar |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `mark_sheets`

School data (has `org_id`, row-level security). Entity `MarkSheet` in [`backend/src/modules/exams/entities/mark-sheet.entity.ts`](../../../backend/src/modules/exams/entities/mark-sheet.entity.ts).

> One exam subject's marks for one section, and where they are in the workflow.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `exam_subject_id` | uuid |  | `exam_subjects` |
| `section_id` | uuid |  | `sections` |
| `status` | varchar |  |  |
| `first_submitted_at` | timestamptz | yes |  |
| `submitted_by` | uuid | yes |  |
| `submitted_at` | timestamptz | yes |  |
| `verified_by` | uuid | yes |  |
| `verified_at` | timestamptz | yes |  |
| `approved_by` | uuid | yes |  |
| `approved_at` | timestamptz | yes |  |
| `reopened_by` | uuid | yes |  |
| `reopened_at` | timestamptz | yes |  |
| `reopen_reason` | text | yes |  |
| `published_at` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `marks`

School data (has `org_id`, row-level security). Entity `Mark` in [`backend/src/modules/exams/entities/mark.entity.ts`](../../../backend/src/modules/exams/entities/mark.entity.ts).

> One student's mark in one component of a mark sheet.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `mark_sheet_id` | uuid |  | `mark_sheets` |
| `enrollment_id` | uuid |  | `student_enrollments` |
| `component_id` | uuid |  | `exam_subject_components` |
| `value` | numeric | yes |  |
| `absent` | boolean |  |  |
| `exempt` | boolean |  |  |
| `updated_by` | uuid | yes |  |
| `updated_at` | timestamp (set on update) |  |  |

### `result_definitions`

School data (has `org_id`, row-level security). Entity `ResultDefinition` in [`backend/src/modules/exams/entities/result-definition.entity.ts`](../../../backend/src/modules/exams/entities/result-definition.entity.ts).

> Which exams make up a class's result, and with what weights: one exam (made automatically when the exam opens, `examId` set) or a combined session result such as 30% half-yearly + 70% annual. Results are tabulated and published per definition.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `academic_year_id` | uuid |  | `academic_years` |
| `class_id` | uuid |  | `classes` |
| `name` | varchar |  |  |
| `items` | jsonb |  |  |
| `exam_id` | uuid | yes | `exams` |
| `computed_at` | timestamptz | yes |  |
| `published_at` | timestamptz | yes |  |
| `published_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `result_subjects`

School data (has `org_id`, row-level security). Entity `ResultSubject` in [`backend/src/modules/exams/entities/result-subject.entity.ts`](../../../backend/src/modules/exams/entities/result-subject.entity.ts).

> One subject of a student's result.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `result_id` | uuid |  | `results` |
| `class_subject_id` | uuid |  | `class_subjects` |
| `marks` | numeric |  |  |
| `full_marks` | numeric |  |  |
| `percentage` | numeric |  |  |
| `grade` | varchar | yes |  |
| `point` | numeric | yes |  |
| `passed` | boolean |  |  |
| `absent` | boolean |  |  |
| `exempt` | boolean |  |  |
| `is_fourth` | boolean |  |  |
| `grace` | numeric |  |  |
| `components` | jsonb |  |  |

### `results`

School data (has `org_id`, row-level security). Entity `Result` in [`backend/src/modules/exams/entities/result.entity.ts`](../../../backend/src/modules/exams/entities/result.entity.ts).

> A student's tabulated result for a definition.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `result_definition_id` | uuid |  | `result_definitions` |
| `enrollment_id` | uuid |  | `student_enrollments` |
| `section_id` | uuid |  |  |
| `total` | integer |  |  |
| `full_marks` | integer |  |  |
| `percentage` | integer |  |  |
| `gpa` | integer | yes |  |
| `gpa_without_fourth` | integer | yes |  |
| `grade` | varchar |  |  |
| `passed` | boolean |  |  |
| `failed_count` | int |  |  |
| `grace_used` | integer |  |  |
| `position_section` | int | yes |  |
| `position_class` | int | yes |  |
| `remarks` | text | yes |  |
| `remarks_by` | uuid | yes |  |
| `co_scholastic` | jsonb | yes |  |
| `report_card_file_id` | uuid | yes |  |
| `computed_at` | timestamptz |  |  |
| `published_at` | timestamptz | yes |  |

## fees

### `adjustments`

School data (has `org_id`, row-level security). Entity `Adjustment` in [`backend/src/modules/fees/entities/adjustment.entity.ts`](../../../backend/src/modules/fees/entities/adjustment.entity.ts).

> A refund, waiver or correction on an invoice line (PRD 6.10). Balances change only once approved; the record stays as the audit trail.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `type` | varchar |  |  |
| `invoice_line_id` | uuid |  | `invoice_lines` |
| `invoice_id` | uuid |  |  |
| `amount` | bigint (money, paise) |  |  |
| `paid_from` | varchar | yes |  |
| `reason` | text |  |  |
| `status` | varchar |  |  |
| `requested_by` | uuid | yes |  |
| `decided_by` | uuid | yes |  |
| `decided_at` | timestamptz | yes |  |
| `decision_note` | text | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `billing_runs`

School data (has `org_id`, row-level security). Entity `BillingRun` in [`backend/src/modules/fees/entities/billing-run.entity.ts`](../../../backend/src/modules/fees/entities/billing-run.entity.ts).

> One invoice generation for a period (the scheduler runs once per period).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `period` | varchar |  |  |
| `automatic` | boolean |  |  |
| `class_ids` | uuid[] |  |  |
| `invoices_created` | int |  |  |
| `lines_created` | int |  |  |
| `started_by` | uuid | yes |  |
| `finished_at` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |

### `discount_types`

School data (has `org_id`, row-level security). Entity `DiscountType` in [`backend/src/modules/fees/entities/discount.entity.ts`](../../../backend/src/modules/fees/entities/discount.entity.ts).

> A kind of discount (sibling, merit, staff child, …).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `code` | varchar |  |  |
| `kind` | varchar |  |  |
| `value` | bigint (money, paise) |  |  |
| `applies_to_head_ids` | uuid[] |  |  |
| `is_active` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `expense_categories`

School data (has `org_id`, row-level security). Entity `ExpenseCategory` in [`backend/src/modules/fees/entities/ledger.entity.ts`](../../../backend/src/modules/fees/entities/ledger.entity.ts).

> An expense category (utilities, salaries, stationery, …).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `is_active` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |

### `expenses`

School data (has `org_id`, row-level security). Entity `Expense` in [`backend/src/modules/fees/entities/ledger.entity.ts`](../../../backend/src/modules/fees/entities/ledger.entity.ts).

> A paid expense voucher. Never edited: voiding it writes a reversal.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `voucher_no` | varchar |  |  |
| `category_id` | uuid |  | `expense_categories` |
| `amount` | bigint (money, paise) |  |  |
| `paid_from` | varchar |  |  |
| `date` | date |  |  |
| `note` | text | yes |  |
| `attachment_file_ids` | uuid[] |  |  |
| `created_by` | uuid | yes |  |
| `voided_at` | timestamptz | yes |  |
| `voided_by` | uuid | yes |  |
| `void_reason` | text | yes |  |
| `created_at` | timestamp (set on insert) |  |  |

### `fee_heads`

School data (has `org_id`, row-level security). Entity `FeeHead` in [`backend/src/modules/fees/entities/fee-head.entity.ts`](../../../backend/src/modules/fees/entities/fee-head.entity.ts).

> A kind of fee (tuition, admission, exam, …), billed at its frequency.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `name_bn` | varchar | yes |  |
| `frequency` | varchar |  |  |
| `is_active` | boolean |  |  |
| `sort_order` | int |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `fee_structure_items`

School data (has `org_id`, row-level security). Entity `FeeStructureItem` in [`backend/src/modules/fees/entities/fee-structure.entity.ts`](../../../backend/src/modules/fees/entities/fee-structure.entity.ts).

> One head's amount in a structure.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `fee_structure_id` | uuid |  | `fee_structures` |
| `fee_head_id` | uuid |  | `fee_heads` |
| `amount` | bigint (money, paise) |  |  |
| `due_day` | int | yes |  |
| `months` | int[] | yes |  |

### `fee_structures`

School data (has `org_id`, row-level security). Entity `FeeStructure` in [`backend/src/modules/fees/entities/fee-structure.entity.ts`](../../../backend/src/modules/fees/entities/fee-structure.entity.ts).

> What a class pays in a session (PRD 6.10), optionally only for one group or shift, between effective dates. For each head the most specific structure in effect wins (group and shift over either over neither).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `academic_year_id` | uuid |  | `academic_years` |
| `class_id` | uuid |  | `classes` |
| `subject_group_id` | uuid | yes | `subject_groups` |
| `shift_id` | uuid | yes | `shifts` |
| `effective_from` | date |  |  |
| `effective_to` | date | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `invoice_lines`

School data (has `org_id`, row-level security). Entity `InvoiceLine` in [`backend/src/modules/fees/entities/invoice.entity.ts`](../../../backend/src/modules/fees/entities/invoice.entity.ts).

> One charge on an invoice; outstanding = net − adjusted − allocated + refunded.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `invoice_id` | uuid |  | `invoices` |
| `student_id` | uuid |  |  |
| `kind` | varchar |  |  |
| `fee_head_id` | uuid | yes | `fee_heads` |
| `late_fine_rule_id` | uuid | yes | `late_fine_rules` |
| `period` | varchar |  |  |
| `description` | varchar |  |  |
| `amount` | integer |  |  |
| `discount` | integer |  |  |
| `discounts` | jsonb |  |  |
| `net` | integer |  |  |
| `adjusted` | integer |  |  |
| `allocated` | integer |  |  |
| `refunded` | integer |  |  |
| `cancelled` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `invoices`

School data (has `org_id`, row-level security). Entity `Invoice` in [`backend/src/modules/fees/entities/invoice.entity.ts`](../../../backend/src/modules/fees/entities/invoice.entity.ts).

> A student's bill (PRD 6.10). Totals are cached from its lines and only written inside the transaction that changes them (billing, allocation, adjustment); the nightly check recomputes them and reports drift.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `number` | varchar |  |  |
| `kind` | varchar |  |  |
| `student_id` | uuid |  | `students` |
| `enrollment_id` | uuid |  | `student_enrollments` |
| `period` | varchar |  |  |
| `issue_date` | date |  |  |
| `due_date` | date |  |  |
| `status` | varchar |  |  |
| `total` | integer |  |  |
| `discount_total` | integer |  |  |
| `fine_total` | integer |  |  |
| `net_total` | integer |  |  |
| `adjusted_total` | integer |  |  |
| `allocated_total` | integer |  |  |
| `refunded_total` | integer |  |  |
| `bank_reference` | varchar |  |  |
| `note` | text | yes |  |
| `reminders_sent` | int |  |  |
| `created_by` | uuid | yes |  |
| `cancelled_at` | timestamptz | yes |  |
| `cancelled_by` | uuid | yes |  |
| `cancel_reason` | text | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `late_fine_rules`

School data (has `org_id`, row-level security). Entity `LateFineRule` in [`backend/src/modules/fees/entities/late-fine-rule.entity.ts`](../../../backend/src/modules/fees/entities/late-fine-rule.entity.ts).

> A late fine (PRD 6.10): fixed or per day after a grace period.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `fee_head_id` | uuid | yes | `fee_heads` |
| `kind` | varchar |  |  |
| `amount` | bigint (money, paise) |  |  |
| `grace_days` | int | yes |  |
| `max_amount` | bigint (money, paise) | yes |  |
| `is_active` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `ledger_entries`

School data (has `org_id`, row-level security). Entity `LedgerEntry` in [`backend/src/modules/fees/entities/ledger.entity.ts`](../../../backend/src/modules/fees/entities/ledger.entity.ts).

> Single-entry cash and bank ledger: one row per money movement, written in the same transaction as the payment, reversal, refund or expense.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `date` | date |  |  |
| `direction` | varchar |  |  |
| `account` | varchar |  |  |
| `amount` | bigint (money, paise) |  |  |
| `source_type` | varchar |  |  |
| `source_id` | uuid |  |  |
| `description` | varchar |  |  |
| `created_at` | timestamp (set on insert) |  |  |

### `payment_allocations`

School data (has `org_id`, row-level security). Entity `PaymentAllocation` in [`backend/src/modules/fees/entities/payment.entity.ts`](../../../backend/src/modules/fees/entities/payment.entity.ts).

> The part of a payment that settles one invoice line.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `payment_id` | uuid |  | `payments` |
| `invoice_line_id` | uuid |  | `invoice_lines` |
| `invoice_id` | uuid |  | `invoices` |
| `amount` | bigint (money, paise) |  |  |
| `reversed_at` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |

### `payment_reversals`

School data (has `org_id`, row-level security). Entity `PaymentReversal` in [`backend/src/modules/fees/entities/payment.entity.ts`](../../../backend/src/modules/fees/entities/payment.entity.ts).

> Why and by whom a payment was reversed (receipt cancellation).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `payment_id` | uuid |  | `payments` |
| `receipt_id` | uuid |  |  |
| `amount` | bigint (money, paise) |  |  |
| `reason` | text |  |  |
| `reversed_by` | uuid | yes |  |
| `reversed_at` | timestamp (set on insert) |  |  |

### `payments`

School data (has `org_id`, row-level security). Entity `Payment` in [`backend/src/modules/fees/entities/payment.entity.ts`](../../../backend/src/modules/fees/entities/payment.entity.ts).

> Money received (PRD 6.10). Never edited or deleted: a cancelled receipt reverses it (`payment_reversals`) and releases its allocations.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `student_id` | uuid | yes | `students` |
| `payer_guardian_id` | uuid | yes | `guardians` |
| `channel` | varchar |  |  |
| `amount` | bigint (money, paise) |  |  |
| `reference` | varchar | yes |  |
| `received_by` | uuid | yes |  |
| `received_at` | timestamptz |  |  |
| `received_on` | date |  |  |
| `status` | varchar |  |  |
| `created_at` | timestamp (set on insert) |  |  |

### `receipts`

School data (has `org_id`, row-level security). Entity `Receipt` in [`backend/src/modules/fees/entities/payment.entity.ts`](../../../backend/src/modules/fees/entities/payment.entity.ts).

> The numbered receipt of a payment (gap-free, never reused).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `number` | varchar |  |  |
| `payment_id` | uuid |  | `payments` |
| `issued_at` | timestamptz |  |  |
| `issued_by` | uuid | yes |  |
| `status` | varchar |  |  |
| `cancel_reason` | text | yes |  |
| `cancelled_by` | uuid | yes |  |
| `cancelled_at` | timestamptz | yes |  |

### `student_discounts`

School data (has `org_id`, row-level security). Entity `StudentDiscount` in [`backend/src/modules/fees/entities/discount.entity.ts`](../../../backend/src/modules/fees/entities/discount.entity.ts).

> A discount given to a student for some periods; applies once approved.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `student_id` | uuid |  | `students` |
| `discount_type_id` | uuid |  | `discount_types` |
| `value_override` | bigint (money, paise) | yes |  |
| `from_period` | varchar |  |  |
| `to_period` | varchar | yes |  |
| `status` | varchar |  |  |
| `reason` | text | yes |  |
| `requested_by` | uuid | yes |  |
| `decided_by` | uuid | yes |  |
| `decided_at` | timestamptz | yes |  |
| `decision_note` | text | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## files

### `files`

School data (has `org_id`, row-level security). Entity `StoredFile` in [`backend/src/modules/files/entities/stored-file.entity.ts`](../../../backend/src/modules/files/entities/stored-file.entity.ts).

> Metadata of one object in storage. The bytes live in S3 under `key`; owning records (student photo, document, export job) point at `id`.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | varchar |  |  |
| `key` | varchar |  |  |
| `original_name` | varchar |  |  |
| `mime` | varchar |  |  |
| `size` | int |  |  |
| `sha256` | char |  |  |
| `purpose` | varchar |  |  |
| `uploaded_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |

## geo

### `geo_districts`

Platform table (shared by all schools). Entity `GeoDistrict` in [`backend/src/modules/geo/entities/geo-district.entity.ts`](../../../backend/src/modules/geo/entities/geo-district.entity.ts).

> BBS district (platform data, same for every school; seeded from `~/shared/geo`).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `id` | int |  |  |
| `division_id` | int |  | `geo_divisions` |
| `name` | varchar |  |  |
| `name_bn` | varchar |  |  |

### `geo_divisions`

Platform table (shared by all schools). Entity `GeoDivision` in [`backend/src/modules/geo/entities/geo-division.entity.ts`](../../../backend/src/modules/geo/entities/geo-division.entity.ts).

> BBS division (platform data, same for every school; seeded from `~/shared/geo`).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `id` | int |  |  |
| `name` | varchar |  |  |
| `name_bn` | varchar |  |  |

### `geo_upazilas`

Platform table (shared by all schools). Entity `GeoUpazila` in [`backend/src/modules/geo/entities/geo-upazila.entity.ts`](../../../backend/src/modules/geo/entities/geo-upazila.entity.ts).

> BBS upazila (platform data, same for every school; seeded from `~/shared/geo`).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `id` | int |  |  |
| `district_id` | int |  | `geo_districts` |
| `name` | varchar |  |  |
| `name_bn` | varchar |  |  |

## grading

### `class_grading`

School data (has `org_id`, row-level security). Entity `ClassGrading` in [`backend/src/modules/grading/entities/class-grading.entity.ts`](../../../backend/src/modules/grading/entities/class-grading.entity.ts).

> The grading system a class uses in a session (else the default).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `academic_year_id` | uuid |  | `academic_years` |
| `class_id` | uuid |  | `classes` |
| `grading_system_id` | uuid |  | `grading_systems` |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `grade_scale_items`

School data (has `org_id`, row-level security). Entity `GradeScaleItem` in [`backend/src/modules/grading/entities/grade-scale-item.entity.ts`](../../../backend/src/modules/grading/entities/grade-scale-item.entity.ts).

> One band of a grade scale, by percentage of full marks (A+ = 80–100).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `grading_system_id` | uuid |  | `grading_systems` |
| `letter` | varchar |  |  |
| `min_percent` | numeric |  |  |
| `max_percent` | numeric |  |  |
| `point` | numeric |  |  |
| `is_fail` | boolean |  |  |
| `sort_order` | int |  |  |

### `grading_systems`

School data (has `org_id`, row-level security). Entity `GradingSystem` in [`backend/src/modules/grading/entities/grading-system.entity.ts`](../../../backend/src/modules/grading/entities/grading-system.entity.ts).

> A school's grading system (PRD 6.9): its grade scale (`items`) and the rules the engine applies. Classes use one per session (`class_grading`), or the school's default.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `kind` | varchar |  |  |
| `rules` | jsonb |  |  |
| `template_code` | varchar | yes |  |
| `is_default` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## guardians

### `guardians`

School data (has `org_id`, row-level security). Entity `Guardian` in [`backend/src/modules/guardians/entities/guardian.entity.ts`](../../../backend/src/modules/guardians/entities/guardian.entity.ts).

> A parent or guardian (PRD 6.6); one can be linked to several students. The phone (normalized) is unique in the school and is how imports match an existing guardian. Every guardian gets a portal login (`user_id`).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `name_bn` | varchar | yes |  |
| `phone` | varchar | yes |  |
| `email` | varchar | yes |  |
| `address` | text | yes |  |
| `occupation` | varchar | yes |  |
| `income` | bigint | yes |  |
| `nid` | text (encrypted) | yes |  |
| `user_id` | uuid | yes | `users` |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |
| `deleted_at` | timestamp (soft delete) |  |  |

### `student_guardians`

School data (has `org_id`, row-level security). Entity `StudentGuardian` in [`backend/src/modules/guardians/entities/student-guardian.entity.ts`](../../../backend/src/modules/guardians/entities/student-guardian.entity.ts).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `student_id` | uuid |  | `students` |
| `guardian_id` | uuid |  | `guardians` |
| `relation` | varchar |  |  |
| `is_primary` | boolean |  |  |
| `is_emergency` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |

## holidays

### `holidays`

School data (has `org_id`, row-level security). Entity `Holiday` in [`backend/src/modules/holidays/entities/holiday.entity.ts`](../../../backend/src/modules/holidays/entities/holiday.entity.ts).

> A day or run of days without classes (PRD 6.7): for the whole school, or only some classes. Attendance can't be taken on them.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `name_bn` | varchar | yes |  |
| `type` | varchar |  |  |
| `date_from` | date |  |  |
| `date_to` | date |  |  |
| `class_ids` | uuid[] |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## homework

### `homework`

School data (has `org_id`, row-level security). Entity `Homework` in [`backend/src/modules/homework/entities/homework.entity.ts`](../../../backend/src/modules/homework/entities/homework.entity.ts).

> Homework a subject teacher sets for a section, due on a day.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `section_id` | uuid |  | `sections` |
| `class_subject_id` | uuid |  | `class_subjects` |
| `title` | varchar |  |  |
| `description` | text | yes |  |
| `assigned_on` | date |  |  |
| `due_date` | date |  |  |
| `attachment_file_ids` | uuid[] |  |  |
| `created_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `homework_submissions`

School data (has `org_id`, row-level security). Entity `HomeworkSubmission` in [`backend/src/modules/homework/entities/homework-submission.entity.ts`](../../../backend/src/modules/homework/entities/homework-submission.entity.ts).

> A student handed the homework in (no row: not handed in).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `homework_id` | uuid |  | `homework` |
| `enrollment_id` | uuid |  |  |
| `marked_by` | uuid | yes |  |
| `marked_at` | timestamptz |  |  |

## idempotency

### `idempotency_keys`

School data (has `org_id`, row-level security). Entity `IdempotencyKey` in [`backend/src/modules/idempotency/entities/idempotency-key.entity.ts`](../../../backend/src/modules/idempotency/entities/idempotency-key.entity.ts).

> One `Idempotency-Key` a client sent to an `@Idempotent()` endpoint. While the first request runs, `statusCode` is null; afterwards the response is kept for 24 hours so a retry gets the same answer instead of a second payment or a second attendance submission.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `key` | varchar |  |  |
| `user_id` | uuid | yes |  |
| `request_hash` | char |  |  |
| `status_code` | int | yes |  |
| `response` | jsonb | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `expires_at` | timestamptz |  |  |

## imports

### `imports`

School data (has `org_id`, row-level security). Entity `ImportBatch` in [`backend/src/modules/imports/entities/import.entity.ts`](../../../backend/src/modules/imports/entities/import.entity.ts).

> An Excel import (PRD 6.2): uploaded, validated row by row in a job (preview with errors), then committed in another.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `type` | varchar |  |  |
| `file_id` | uuid | yes | `files` |
| `status` | varchar |  |  |
| `mode` | varchar |  |  |
| `academic_year_id` | uuid | yes |  |
| `mark_sheet_id` | uuid | yes |  |
| `totals` | jsonb | yes |  |
| `errors` | jsonb |  |  |
| `rows` | jsonb |  |  |
| `column_map` | jsonb | yes |  |
| `file_headers` | jsonb | yes |  |
| `failure` | text | yes |  |
| `created_by` | uuid | yes |  |
| `committed_at` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## jobs

### `jobs`

School data (has `org_id`, row-level security). Entity `Job` in [`backend/src/modules/jobs/entities/job.entity.ts`](../../../backend/src/modules/jobs/entities/job.entity.ts).

> Tracks one background job (import, invoice run, PDF batch, export) so the client can poll its progress. The queue holds the work; this row holds what the user sees.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `type` | varchar |  |  |
| `status` | varchar |  |  |
| `progress` | smallint |  |  |
| `result` | jsonb | yes |  |
| `error` | text | yes |  |
| `attempts` | int |  |  |
| `created_by` | uuid | yes |  |
| `file_id` | uuid | yes |  |
| `started_at` | timestamptz | yes |  |
| `finished_at` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## library

### `library_books`

School data (has `org_id`, row-level security). Entity `LibraryBook` in [`backend/src/modules/library/entities/library.entity.ts`](../../../backend/src/modules/library/entities/library.entity.ts).

> A title in the library catalogue.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `title` | varchar |  |  |
| `author` | varchar | yes |  |
| `isbn` | varchar | yes |  |
| `category` | varchar | yes |  |
| `publisher` | varchar | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `library_copies`

School data (has `org_id`, row-level security). Entity `LibraryCopy` in [`backend/src/modules/library/entities/library.entity.ts`](../../../backend/src/modules/library/entities/library.entity.ts).

> One physical copy, by its accession number.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `book_id` | uuid |  | `library_books` |
| `accession_no` | varchar |  |  |
| `status` | varchar |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `library_issues`

School data (has `org_id`, row-level security). Entity `LibraryIssue` in [`backend/src/modules/library/entities/library.entity.ts`](../../../backend/src/modules/library/entities/library.entity.ts).

> A copy lent to a student, and its return (with any late fine).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `copy_id` | uuid |  | `library_copies` |
| `student_id` | uuid |  |  |
| `issued_on` | date |  |  |
| `due_on` | date |  |  |
| `returned_on` | date | yes |  |
| `fine` | bigint (money, paise) |  |  |
| `fine_invoice_id` | uuid | yes |  |
| `issued_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## memberships

### `memberships`

Platform table (shared by all schools). Entity `Membership` in [`backend/src/modules/memberships/entities/membership.entity.ts`](../../../backend/src/modules/memberships/entities/membership.entity.ts).

> Links a global {@link User} to an {@link Organization}. Holds everything that is per-school about a user: their platform-level role (owner/admin/ member), their school-admin flag (bypasses tenant RBAC) and their status inside that school. Org-scoped: protected by row-level security on `org_id`.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `id` | uuid (primary key) |  |  |
| `user_id` | uuid |  | `users` |
| `org_id` | uuid |  | `organizations` |
| `role` | enum |  |  |
| `is_admin` | boolean |  |  |
| `status` | enum |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## notices

### `notice_reads`

School data (has `org_id`, row-level security). Entity `NoticeRead` in [`backend/src/modules/notices/entities/notice.entity.ts`](../../../backend/src/modules/notices/entities/notice.entity.ts).

> A read receipt.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `notice_id` | uuid |  | `notices` |
| `user_id` | uuid |  | `users` |
| `read_at` | timestamp (set on insert) |  |  |

### `notices`

School data (has `org_id`, row-level security). Entity `Notice` in [`backend/src/modules/notices/entities/notice.entity.ts`](../../../backend/src/modules/notices/entities/notice.entity.ts).

> A notice (PRD 6.13 notice board): targeted, scheduled with `publish_at`, optionally pinned, expiring and public (the school's home page).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `title` | varchar |  |  |
| `body` | text |  |  |
| `attachment_file_ids` | uuid[] |  |  |
| `audience` | jsonb |  |  |
| `publish_at` | timestamptz |  |  |
| `expires_at` | timestamptz | yes |  |
| `pinned` | boolean |  |  |
| `is_public` | boolean |  |  |
| `created_by` | uuid | yes |  |
| `notified_at` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## notifications

### `delivery_logs`

School data (has `org_id`, row-level security). Entity `DeliveryLog` in [`backend/src/modules/notifications/entities/notification.entity.ts`](../../../backend/src/modules/notifications/entities/notification.entity.ts).

> One message on one channel to one recipient: the communication log.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `channel` | varchar |  |  |
| `user_id` | uuid | yes |  |
| `recipient` | varchar |  |  |
| `template_key` | varchar |  |  |
| `subject` | varchar |  |  |
| `body` | text | yes |  |
| `link` | varchar | yes |  |
| `status` | varchar |  |  |
| `provider_message_id` | varchar | yes |  |
| `error` | text | yes |  |
| `attempts` | int |  |  |
| `sent_at` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `notification_templates`

School data (has `org_id`, row-level security). Entity `NotificationTemplate` in [`backend/src/modules/notifications/entities/notification.entity.ts`](../../../backend/src/modules/notifications/entities/notification.entity.ts).

> A school's wording of a notification, replacing the code default.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `key` | varchar |  |  |
| `channel` | varchar |  |  |
| `locale` | varchar |  |  |
| `subject` | varchar |  |  |
| `body` | text |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `notifications`

School data (has `org_id`, row-level security). Entity `Notification` in [`backend/src/modules/notifications/entities/notification.entity.ts`](../../../backend/src/modules/notifications/entities/notification.entity.ts).

> An in-app notification for one user (PRD 6.13).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `user_id` | uuid |  | `users` |
| `type` | varchar |  |  |
| `title` | varchar |  |  |
| `body` | text |  |  |
| `link` | varchar | yes |  |
| `data` | jsonb |  |  |
| `read_at` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |

## numbering

### `numbering_sequences`

School data (has `org_id`, row-level security). Entity `NumberingSequence` in [`backend/src/modules/numbering/entities/numbering-sequence.entity.ts`](../../../backend/src/modules/numbering/entities/numbering-sequence.entity.ts).

> Next value of one counter, e.g. `receipt` for scope `2026`. Rows are created on first use and only ever incremented inside the caller's transaction (see NumberingService).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `key` | varchar |  |  |
| `scope` | varchar |  |  |
| `next_value` | bigint |  |  |

## online-payments

### `payment_orders`

School data (has `org_id`, row-level security). Entity `PaymentOrder` in [`backend/src/modules/online-payments/entities/payment-order.entity.ts`](../../../backend/src/modules/online-payments/entities/payment-order.entity.ts).

> An online payment attempt: what a parent chose to pay, the gateway's order for it, and, once paid, the payments and receipts it became. Settling is idempotent (the client callback and the webhook both land here). When a line was settled at the counter in the meantime, the part that could not be allocated is kept in `excess` for the school to refund.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `purpose` | varchar |  |  |
| `status` | varchar |  |  |
| `amount` | bigint (money, paise) |  |  |
| `currency` | varchar |  |  |
| `gateway` | varchar |  |  |
| `gateway_order_id` | varchar | yes |  |
| `gateway_payment_id` | varchar | yes |  |
| `captured_amount` | bigint (money, paise) | yes |  |
| `captured_currency` | varchar | yes |  |
| `payer_user_id` | uuid |  |  |
| `lines` | jsonb |  |  |
| `student_id` | uuid | yes |  |
| `payment_ids` | uuid[] |  |  |
| `excess` | bigint (money, paise) |  |  |
| `failure_reason` | varchar | yes |  |
| `paid_at` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## organizations

### `organization_domains`

School data (has `org_id`, row-level security). Entity `OrganizationDomain` in [`backend/src/modules/organizations/entities/organization-domain.entity.ts`](../../../backend/src/modules/organizations/entities/organization-domain.entity.ts).

> A custom app host a school maps to the product, e.g. `erp.acme-scl.com` (see doc/domains-and-routing.md, section 7).  * Org-scoped (RLS) so a school's own domain settings can be managed through the tenant repositories. Resolving a host to its school happens before any tenant is known, so `OrganizationService.findByDomain` reads it through the root connection.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `hostname` | varchar |  |  |
| `is_primary` | boolean |  |  |
| `status` | varchar |  |  |
| `verification_token` | varchar |  |  |
| `verified_at` | timestamptz | yes |  |
| `tls_status` | varchar |  |  |
| `last_checked_at` | timestamptz | yes |  |
| `dns_failing_since` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `organization_slug_history`

Platform table (shared by all schools). Entity `OrganizationSlugHistory` in [`backend/src/modules/organizations/entities/organization-slug-history.entity.ts`](../../../backend/src/modules/organizations/entities/organization-slug-history.entity.ts).

> A school's previous slug (doc/domains-and-routing.md, section 2). Until `expires_at` (12 months after the rename) it redirects to the school's current slug and no other school can claim it. Platform table: read before a tenant is known, through the root connection, so it is not `OrgScopedEntity` and has no RLS.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `id` | uuid (primary key) |  |  |
| `org_id` | uuid |  | `organizations` |
| `slug` | varchar |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `expires_at` | timestamptz |  |  |

### `organizations`

Platform table (shared by all schools). Entity `Organization` in [`backend/src/modules/organizations/entities/organization.entity.ts`](../../../backend/src/modules/organizations/entities/organization.entity.ts).

> A school (tenant). All tenanted rows reference it via `org_id`, so deleting an organization cascades through every school-owned table.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `slug` | varchar |  |  |
| `status` | enum |  |  |
| `type` | enum |  |  |
| `plan_id` | uuid | yes | `plans` |
| `add_on_modules` | text[] |  |  |
| `limit_overrides` | jsonb | yes |  |
| `trial_ends_at` | timestamptz | yes |  |
| `onboarding_completed_at` | timestamptz | yes |  |
| `curriculum_template` | varchar | yes |  |
| `listed_in_directory` | boolean |  |  |
| `eiin` | varchar | yes |  |
| `logo_file_id` | uuid | yes |  |
| `parent_org_id` | uuid | yes | `organizations` |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## payroll

### `payroll_runs`

School data (has `org_id`, row-level security). Entity `PayrollRun` in [`backend/src/modules/payroll/entities/payroll.entity.ts`](../../../backend/src/modules/payroll/entities/payroll.entity.ts).

> A month's payroll: draft until finalised.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `period` | varchar |  |  |
| `status` | varchar |  |  |
| `created_by` | uuid | yes |  |
| `finalized_at` | timestamptz | yes |  |
| `finalized_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `payslips`

School data (has `org_id`, row-level security). Entity `Payslip` in [`backend/src/modules/payroll/entities/payroll.entity.ts`](../../../backend/src/modules/payroll/entities/payroll.entity.ts).

> One employee's pay for a run.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `run_id` | uuid |  | `payroll_runs` |
| `employee_id` | uuid |  |  |
| `days_in_month` | int |  |  |
| `lop_days` | numeric |  |  |
| `gross` | integer |  |  |
| `earnings` | jsonb |  |  |
| `deductions` | jsonb |  |  |
| `total_deductions` | integer |  |  |
| `net` | integer |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `salary_structures`

School data (has `org_id`, row-level security). Entity `SalaryStructure` in [`backend/src/modules/payroll/entities/payroll.entity.ts`](../../../backend/src/modules/payroll/entities/payroll.entity.ts).

> An employee's monthly salary (minor units).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `employee_id` | uuid |  |  |
| `basic` | integer |  |  |
| `hra` | integer |  |  |
| `da` | integer |  |  |
| `other_allowances` | integer |  |  |
| `pf_applicable` | boolean |  |  |
| `esi_applicable` | boolean |  |  |
| `tds_monthly` | integer |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## plans

### `plans`

Platform table (shared by all schools). Entity `Plan` in [`backend/src/modules/plans/entities/plan.entity.ts`](../../../backend/src/modules/plans/entities/plan.entity.ts).

> A subscription plan (PRD 3.3, 6.1). Platform table, read through the root connection; not org-scoped. Money is in minor units (poisha).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `id` | uuid (primary key) |  |  |
| `code` | varchar |  |  |
| `name` | varchar |  |  |
| `price_per_student` | bigint |  |  |
| `min_fee` | bigint |  |  |
| `currency` | varchar |  |  |
| `modules` | text[] |  |  |
| `limits` | jsonb |  |  |
| `is_active` | boolean |  |  |
| `sort_order` | int |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## promotions

### `promotion_batch_items`

School data (has `org_id`, row-level security). Entity `PromotionBatchItem` in [`backend/src/modules/promotions/entities/promotion-batch-item.entity.ts`](../../../backend/src/modules/promotions/entities/promotion-batch-item.entity.ts).

> One student's outcome in a promotion batch.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `batch_id` | uuid |  | `promotion_batches` |
| `student_id` | uuid |  | `students` |
| `enrollment_id` | uuid | yes | `student_enrollments` |
| `outcome` | varchar |  |  |
| `to_class_id` | uuid | yes | `classes` |
| `to_section_id` | uuid | yes | `sections` |
| `new_roll` | varchar | yes |  |
| `overridden` | boolean |  |  |
| `note` | text | yes |  |
| `new_enrollment_id` | uuid | yes |  |
| `previous_status` | varchar | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `promotion_batches`

School data (has `org_id`, row-level security). Entity `PromotionBatch` in [`backend/src/modules/promotions/entities/promotion-batch.entity.ts`](../../../backend/src/modules/promotions/entities/promotion-batch.entity.ts).

> Promotion of one class from one session to the next (PRD 6.6): a draft with one item per student to preview and adjust, then committed in one go, and reversible for 24 hours.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `from_year_id` | uuid |  | `academic_years` |
| `to_year_id` | uuid |  | `academic_years` |
| `class_id` | uuid |  | `classes` |
| `status` | varchar |  |  |
| `options` | jsonb |  |  |
| `created_by` | uuid | yes |  |
| `committed_at` | timestamptz | yes |  |
| `committed_by` | uuid | yes |  |
| `rolled_back_at` | timestamptz | yes |  |
| `rolled_back_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## rbac

### `roles`

School data (has `org_id`, row-level security). Entity `Role` in [`backend/src/modules/rbac/entities/role.entity.ts`](../../../backend/src/modules/rbac/entities/role.entity.ts).

> A role inside a tenant schema. Seeded system roles (`isSystem = true`) cannot be deleted or renamed, but their permissions may be adjusted. `permissions` holds keys from the code-defined permission catalog; `scope` says whether they cover the whole school or only the holder's assigned sections and subjects.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `description` | varchar | yes |  |
| `permissions` | text[] |  |  |
| `scope` | enum |  |  |
| `is_system` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `user_roles`

School data (has `org_id`, row-level security). Entity `UserRole` in [`backend/src/modules/rbac/entities/user-role.entity.ts`](../../../backend/src/modules/rbac/entities/user-role.entity.ts).

> Join table assigning org roles to (global) users who are members of the org. A user may hold many roles; their effective permissions are the union of all assigned roles.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `user_id` | uuid |  | `users` |
| `role_id` | uuid |  | `roles` |
| `created_at` | timestamp (set on insert) |  |  |

## rooms

### `rooms`

School data (has `org_id`, row-level security). Entity `Room` in [`backend/src/modules/rooms/entities/room.entity.ts`](../../../backend/src/modules/rooms/entities/room.entity.ts).

> A room (home room of a section; exam halls and timetable later).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `building` | varchar | yes |  |
| `capacity` | int | yes |  |
| `type` | varchar |  |  |
| `is_active` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## sections

### `sections`

School data (has `org_id`, row-level security). Entity `Section` in [`backend/src/modules/sections/entities/section.entity.ts`](../../../backend/src/modules/sections/entities/section.entity.ts).

> A section of a class in one session (Class 6, Section A, 2026), running in one shift (PRD 6.4). Enrollments, teacher assignments and, later, attendance and marks point at it, so a section id alone identifies the class and the session. Session rollover copies sections with new ids.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `academic_year_id` | uuid |  | `academic_years` |
| `class_id` | uuid |  | `classes` |
| `shift_id` | uuid | yes | `shifts` |
| `name` | varchar |  |  |
| `capacity` | int | yes |  |
| `room_id` | uuid | yes | `rooms` |
| `is_active` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## settings

### `org_settings`

School data (has `org_id`, row-level security). Entity `OrgSettings` in [`backend/src/modules/settings/entities/org-settings.entity.ts`](../../../backend/src/modules/settings/entities/org-settings.entity.ts).

> One row per school, created with the organization (`OrgSettingsSeeder`). Each section is a jsonb column holding only what the school changed; null means "all defaults". Read through `SettingsService`, which completes it with the defaults.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `profile` | jsonb | yes |  |
| `locale` | jsonb | yes |  |
| `numbering` | jsonb | yes |  |
| `portal` | jsonb | yes |  |
| `results` | jsonb | yes |  |
| `attendance` | jsonb | yes |  |
| `fees` | jsonb | yes |  |
| `notifications` | jsonb | yes |  |
| `security` | jsonb | yes |  |
| `updated_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## shifts

### `shifts`

School data (has `org_id`, row-level security). Entity `Shift` in [`backend/src/modules/shifts/entities/shift.entity.ts`](../../../backend/src/modules/shifts/entities/shift.entity.ts).

> A school-level shift (morning, day); each section runs in one.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `start_time` | time |  |  |
| `end_time` | time |  |  |
| `sort_order` | int |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## signup

### `signup_requests`

Platform table (shared by all schools). Entity `SignupRequest` in [`backend/src/modules/signup/entities/signup-request.entity.ts`](../../../backend/src/modules/signup/entities/signup-request.entity.ts).

> A self-serve school signup waiting for email verification (PRD 6.2, 7.1). It reserves nothing: the slug is checked again when the link is used, and the school and owner are created only then. Platform table, root connection only. Only the token's hash is stored.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `id` | uuid (primary key) |  |  |
| `school_name` | varchar |  |  |
| `type` | varchar |  |  |
| `slug` | varchar |  |  |
| `owner_name` | varchar |  |  |
| `email` | varchar |  |  |
| `phone` | varchar | yes |  |
| `password_hash` | varchar | yes |  |
| `token_hash` | varchar | yes |  |
| `expires_at` | timestamptz |  |  |
| `completed_at` | timestamptz | yes |  |
| `org_id` | uuid | yes | `organizations` |
| `created_at` | timestamp (set on insert) |  |  |

## staff-attendance

### `staff_attendance`

School data (has `org_id`, row-level security). Entity `StaffAttendance` in [`backend/src/modules/staff-attendance/entities/staff-attendance.entity.ts`](../../../backend/src/modules/staff-attendance/entities/staff-attendance.entity.ts).

> One staff member's attendance on one day.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `employee_id` | uuid |  |  |
| `date` | date |  |  |
| `status` | varchar |  |  |
| `marked_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `staff_leaves`

School data (has `org_id`, row-level security). Entity `StaffLeave` in [`backend/src/modules/staff-attendance/entities/staff-leave.entity.ts`](../../../backend/src/modules/staff-attendance/entities/staff-leave.entity.ts).

> A staff member's leave; approved leave marks the register.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `employee_id` | uuid |  |  |
| `from_date` | date |  |  |
| `to_date` | date |  |  |
| `leave_type` | varchar |  |  |
| `reason` | text | yes |  |
| `status` | varchar |  |  |
| `requested_by` | uuid | yes |  |
| `decided_by` | uuid | yes |  |
| `decided_at` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `substitutions`

School data (has `org_id`, row-level security). Entity `Substitution` in [`backend/src/modules/staff-attendance/entities/substitution.entity.ts`](../../../backend/src/modules/staff-attendance/entities/substitution.entity.ts).

> Who takes an absent teacher's period on a day.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `date` | date |  |  |
| `timetable_id` | uuid |  |  |
| `substitute_employee_id` | uuid |  |  |
| `assigned_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## students

### `student_addresses`

School data (has `org_id`, row-level security). Entity `StudentAddress` in [`backend/src/modules/students/entities/student-address.entity.ts`](../../../backend/src/modules/students/entities/student-address.entity.ts).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `student_id` | uuid |  | `students` |
| `address_type` | varchar |  |  |
| `address_line_1` | varchar |  |  |
| `address_line_2` | varchar | yes |  |
| `city` | varchar | yes |  |
| `district` | varchar | yes |  |
| `state` | varchar | yes |  |
| `division_id` | int | yes | `geo_divisions` |
| `district_id` | int | yes | `geo_districts` |
| `upazila_id` | int | yes | `geo_upazilas` |
| `postal_code` | varchar | yes |  |
| `country` | varchar | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `student_documents`

School data (has `org_id`, row-level security). Entity `StudentDocument` in [`backend/src/modules/students/entities/student-document.entity.ts`](../../../backend/src/modules/students/entities/student-document.entity.ts).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `student_id` | uuid |  | `students` |
| `document_type` | varchar |  |  |
| `title` | varchar | yes |  |
| `file_id` | uuid | yes | `files` |
| `issue_date` | date | yes |  |
| `expiry_date` | date | yes |  |
| `verification_status` | varchar |  |  |
| `verified_by` | uuid | yes |  |
| `verified_at` | timestamptz | yes |  |
| `verification_note` | text | yes |  |
| `created_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |
| `deleted_at` | timestamp (soft delete) |  |  |

### `student_emergency_contacts`

School data (has `org_id`, row-level security). Entity `StudentEmergencyContact` in [`backend/src/modules/students/entities/student-emergency-contact.entity.ts`](../../../backend/src/modules/students/entities/student-emergency-contact.entity.ts).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `student_id` | uuid |  | `students` |
| `name` | varchar |  |  |
| `relation` | varchar | yes |  |
| `phone` | varchar |  |  |
| `alternate_phone` | varchar | yes |  |
| `priority` | int |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `student_medical_records`

School data (has `org_id`, row-level security). Entity `StudentMedicalRecord` in [`backend/src/modules/students/entities/student-medical-record.entity.ts`](../../../backend/src/modules/students/entities/student-medical-record.entity.ts).

> A student's health profile (PRD 6.6). The text fields are encrypted at rest (`EncryptedColumn`); reading them needs `student_medical:read` and is audited.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `student_id` | uuid |  | `students` |
| `height_cm` | numeric | yes |  |
| `weight_kg` | numeric | yes |  |
| `allergies` | text (encrypted) | yes |  |
| `medical_conditions` | text (encrypted) | yes |  |
| `medications` | text (encrypted) | yes |  |
| `vaccinations` | text (encrypted) | yes |  |
| `disabilities` | text (encrypted) | yes |  |
| `doctor_name` | text (encrypted) | yes |  |
| `doctor_phone` | text (encrypted) | yes |  |
| `insurance_info` | text (encrypted) | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `student_notes`

School data (has `org_id`, row-level security). Entity `StudentNote` in [`backend/src/modules/students/entities/student-note.entity.ts`](../../../backend/src/modules/students/entities/student-note.entity.ts).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `student_id` | uuid |  | `students` |
| `note_type` | varchar |  |  |
| `note` | text |  |  |
| `created_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |
| `deleted_at` | timestamp (soft delete) |  |  |

### `student_status_history`

School data (has `org_id`, row-level security). Entity `StudentStatusHistory` in [`backend/src/modules/students/entities/student-status-history.entity.ts`](../../../backend/src/modules/students/entities/student-status-history.entity.ts).

> One status change of a student, with why and from when (PRD 6.6).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `student_id` | uuid |  | `students` |
| `from_status` | varchar |  |  |
| `to_status` | varchar |  |  |
| `reason` | text | yes |  |
| `effective_date` | date |  |  |
| `changed_by` | uuid | yes |  |
| `created_at` | timestamp (set on insert) |  |  |

### `students`

School data (has `org_id`, row-level security). Entity `Student` in [`backend/src/modules/students/entities/student.entity.ts`](../../../backend/src/modules/students/entities/student.entity.ts).

> A student (PRD 6.6). `admission_number` is the student ID, generated from the school's `numbering.studentId` pattern. Status changes go through `POST /students/:id/status`; enrollment per session lives in `student_enrollments`.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `admission_number` | varchar |  |  |
| `first_name` | varchar |  |  |
| `middle_name` | varchar | yes |  |
| `last_name` | varchar |  |  |
| `name_bn` | varchar | yes |  |
| `birth_reg_no` | varchar | yes |  |
| `blood_group` | varchar | yes |  |
| `previous_school` | varchar | yes |  |
| `rfid_card_no` | varchar | yes |  |
| `dob` | date | yes |  |
| `gender` | varchar | yes |  |
| `religion` | varchar | yes |  |
| `nationality` | varchar | yes |  |
| `email` | varchar | yes |  |
| `phone` | varchar | yes |  |
| `photo_file_id` | uuid | yes | `files` |
| `address` | text | yes |  |
| `admission_date` | date | yes |  |
| `admission_type` | varchar | yes |  |
| `status` | varchar |  |  |
| `user_id` | uuid | yes | `users` |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |
| `deleted_at` | timestamp (soft delete) |  |  |

## subject-groups

### `subject_group_subjects`

School data (has `org_id`, row-level security). Entity `SubjectGroupSubject` in [`backend/src/modules/subject-groups/entities/subject-group-subject.entity.ts`](../../../backend/src/modules/subject-groups/entities/subject-group-subject.entity.ts).

> Membership of a {@link Subject} in a {@link SubjectGroup}.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `subject_group_id` | uuid |  | `subject_groups` |
| `subject_id` | uuid |  | `subjects` |
| `is_compulsory` | boolean |  |  |
| `display_order` | int |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `subject_groups`

School data (has `org_id`, row-level security). Entity `SubjectGroup` in [`backend/src/modules/subject-groups/entities/subject-group.entity.ts`](../../../backend/src/modules/subject-groups/entities/subject-group.entity.ts).

> A reusable, school-wide stream/grouping of subjects (e.g. Science, Commerce, Arts). Availability to a class in a given year is expressed via `class_subject_groups`; its member subjects via `subject_group_subjects`.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `code` | varchar | yes |  |
| `description` | text | yes |  |
| `is_active` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## subjects

### `subjects`

School data (has `org_id`, row-level security). Entity `Subject` in [`backend/src/modules/subjects/entities/subject.entity.ts`](../../../backend/src/modules/subjects/entities/subject.entity.ts).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `code` | varchar | yes |  |
| `type` | varchar |  |  |
| `credit` | int | yes |  |
| `description` | text | yes |  |
| `is_active` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## teaching

### `class_teachers`

School data (has `org_id`, row-level security). Entity `ClassTeacher` in [`backend/src/modules/teaching/entities/class-teacher.entity.ts`](../../../backend/src/modules/teaching/entities/class-teacher.entity.ts).

> An employee as (a) class teacher of a section, effective-dated (PRD 6.4): a change of teacher ends this row (`effective_to`) and opens a new one, so past records still show who was in charge. Days are inclusive.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `section_id` | uuid |  | `sections` |
| `employee_id` | uuid |  | `employees` |
| `is_primary` | boolean |  |  |
| `effective_from` | date |  |  |
| `effective_to` | date | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `subject_teachers`

School data (has `org_id`, row-level security). Entity `SubjectTeacher` in [`backend/src/modules/teaching/entities/subject-teacher.entity.ts`](../../../backend/src/modules/teaching/entities/subject-teacher.entity.ts).

> An employee teaching a class subject in a section, effective-dated like {@link ClassTeacher}. The class subject is in the section's class and session.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `section_id` | uuid |  | `sections` |
| `class_subject_id` | uuid |  | `class_subjects` |
| `employee_id` | uuid |  | `employees` |
| `effective_from` | date |  |  |
| `effective_to` | date | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## terms

### `terms`

School data (has `org_id`, row-level security). Entity `Term` in [`backend/src/modules/terms/entities/term.entity.ts`](../../../backend/src/modules/terms/entities/term.entity.ts).

> A term or semester inside a session (e.g. Half-yearly, Annual).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `academic_year_id` | uuid |  | `academic_years` |
| `name` | varchar |  |  |
| `start_date` | date |  |  |
| `end_date` | date |  |  |
| `sort_order` | int |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## timetable

### `class_timetables`

School data (has `org_id`, row-level security). Entity `ClassTimetable` in [`backend/src/modules/timetable/entities/class-timetable.entity.ts`](../../../backend/src/modules/timetable/entities/class-timetable.entity.ts).

> One scheduled slot: a subject taught by a teacher in a class-section.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `academic_year_id` | uuid |  | `academic_years` |
| `class_id` | uuid |  | `classes` |
| `section_id` | uuid |  | `sections` |
| `day_of_week` | varchar |  |  |
| `period_id` | uuid |  | `periods` |
| `subject_id` | uuid |  | `subjects` |
| `employee_id` | uuid |  | `employees` |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `periods`

School data (has `org_id`, row-level security). Entity `Period` in [`backend/src/modules/timetable/entities/period.entity.ts`](../../../backend/src/modules/timetable/entities/period.entity.ts).

> A named time slot in the daily schedule (e.g. "Period 1", break).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `start_time` | time | yes |  |
| `end_time` | time | yes |  |
| `display_order` | int |  |  |
| `is_active` | boolean |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `timetable_publications`

School data (has `org_id`, row-level security). Entity `TimetablePublication` in [`backend/src/modules/timetable/entities/timetable-publication.entity.ts`](../../../backend/src/modules/timetable/entities/timetable-publication.entity.ts).

> A section's timetable is published: parents and students can see it.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `section_id` | uuid |  | `sections` |
| `published_at` | timestamptz |  |  |
| `published_by` | uuid | yes |  |

## transport

### `transport_assignments`

School data (has `org_id`, row-level security). Entity `TransportAssignment` in [`backend/src/modules/transport/entities/transport.entity.ts`](../../../backend/src/modules/transport/entities/transport.entity.ts).

> The stop a student boards at (one per student).

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `student_id` | uuid |  |  |
| `stop_id` | uuid |  | `transport_stops` |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `transport_routes`

School data (has `org_id`, row-level security). Entity `TransportRoute` in [`backend/src/modules/transport/entities/transport.entity.ts`](../../../backend/src/modules/transport/entities/transport.entity.ts).

> A bus route with its vehicle, driver and monthly fee.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `name` | varchar |  |  |
| `vehicle_number` | varchar | yes |  |
| `driver_name` | varchar | yes |  |
| `driver_phone` | varchar | yes |  |
| `monthly_fee` | bigint (money, paise) |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

### `transport_stops`

School data (has `org_id`, row-level security). Entity `TransportStop` in [`backend/src/modules/transport/entities/transport.entity.ts`](../../../backend/src/modules/transport/entities/transport.entity.ts).

> A stop on a route, in order, with its pick-up and drop times.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `org_id` | uuid → organizations (school) |  | `organizations` |
| `id` | uuid (primary key) |  |  |
| `route_id` | uuid |  | `transport_routes` |
| `name` | varchar |  |  |
| `pickup_time` | time | yes |  |
| `drop_time` | time | yes |  |
| `sort_order` | int |  |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |

## users

### `users`

Platform table (shared by all schools). Entity `User` in [`backend/src/modules/users/entities/user.entity.ts`](../../../backend/src/modules/users/entities/user.entity.ts).

> A global account (one login across schools). It is identified by an email, a phone number, or both; each is stored normalized (see `common/identity/identifier.ts`) and unique when present.

| Column | Type | Null? | Links to |
| --- | --- | --- | --- |
| `id` | uuid (primary key) |  |  |
| `email` | varchar | yes |  |
| `phone` | varchar | yes |  |
| `password` | varchar |  |  |
| `username` | varchar | yes |  |
| `name` | varchar |  |  |
| `platform_role` | enum |  |  |
| `status` | enum |  |  |
| `email_verified_at` | timestamptz | yes |  |
| `phone_verified_at` | timestamptz | yes |  |
| `must_change_password` | boolean |  |  |
| `password_set` | boolean |  |  |
| `failed_login_count` | int |  |  |
| `locked_until` | timestamptz | yes |  |
| `created_at` | timestamp (set on insert) |  |  |
| `updated_at` | timestamp (set on update) |  |  |
| `deleted_at` | timestamp (soft delete) |  |  |

