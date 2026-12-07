# 06 · Backend modules

All 61 modules in [`backend/src/modules`](../../backend/src/modules), grouped by area. Each row: what it does, the URL prefixes it serves (under `/api`), and the tables it owns. Column details for every table are in [07 · Database tables](07-database-tables.md).

Every module is registered in [`app.module.ts`](../../backend/src/app.module.ts). How a module is laid out inside is in [02 · Backend architecture](02-backend-architecture.md#anatomy-of-a-feature-module).

Areas: [Platform, schools and accounts](#platform-schools-and-accounts) · [Academic structure](#academic-structure) · [Students, staff and families](#students-staff-and-families) · [Daily school life](#daily-school-life) · [Exams and results](#exams-and-results) · [Money](#money) · [Communication and reports](#communication-and-reports) · [Infrastructure](#infrastructure)

## Platform, schools and accounts

| Module | What it does | URL prefixes | Tables |
| --- | --- | --- | --- |
| [`organizations`](../../backend/src/modules/organizations) | Schools (tenants): create, update, suspend, delete; web address (slug) and its history; custom domains with DNS checks. | `/domains`, `/organizations`, `/public/organizations`, `/public/slugs`, `/settings/slug` | `organization_slug_history`, `organizations`, `organization_domains` |
| [`plans`](../../backend/src/modules/plans) | Plans (Free, Basic, Standard, Premium), the module catalog and limits; `EntitlementService` checks what a school may use. | `/platform/plans` | `plans` |
| [`signup`](../../backend/src/modules/signup) | Self-serve school sign-up with email verification, then the school on a 30-day trial. | `/public/signup` | `signup_requests` |
| [`onboarding`](../../backend/src/modules/onboarding) | The new-school checklist, setup templates (curriculum, grading, fee heads, holidays) and the public "find my school". | `/onboarding`, `/public/find-school` | — |
| [`users`](../../backend/src/modules/users) | Global user accounts: platform staff (`/platform/users`) and school users and invitations (`/users`). | `/platform/users`, `/users`, `/users/:userId/roles` | `users` |
| [`memberships`](../../backend/src/modules/memberships) | A user's membership in a school: role, school-admin flag, status. | `/memberships` | `memberships` |
| [`auth`](../../backend/src/modules/auth) | Sign-in for both realms, sessions and refresh tokens, activation, password reset, email verification, handoff between hosts. | `/auth`, `/platform/auth`, `/users` | `auth_tokens`, `user_sessions`, `oauth_states`, `user_identities` |
| [`oauth`](../../backend/src/modules/oauth) | Google sign-in for both realms. | `/auth/identities/google`, `/oauth/google`, `/platform/auth/identities/google` | — |
| [`rbac`](../../backend/src/modules/rbac) | Roles and the permission catalog, the permission guard, system roles seeded per school. | `/permissions`, `/roles` | `roles`, `user_roles` |
| [`access-scope`](../../backend/src/modules/access-scope) | Which sections and subjects an "assigned" (teacher) role may reach today. | — | — |
| [`settings`](../../backend/src/modules/settings) | School settings: profile, locale, numbering, fees, results, notifications, security; the display settings for every member. | `/settings` | `org_settings` |
| [`audit`](../../backend/src/modules/audit) | School audit log (`audit_logs`, append-only) and the platform audit log. | `/audit-logs`, `/platform/audit-logs` | `audit_logs`, `platform_audit_logs` |
| [`data-export`](../../backend/src/modules/data-export) | The full school data export (one CSV per table). | `/settings/export` | — |

## Academic structure

| Module | What it does | URL prefixes | Tables |
| --- | --- | --- | --- |
| [`academic-years`](../../backend/src/modules/academic-years) | Sessions (academic years); one is current. | `/academic-years` | `academic_years` |
| [`terms`](../../backend/src/modules/terms) | Terms within a session. | `/terms` | `terms` |
| [`classes`](../../backend/src/modules/classes) | Classes (permanent, e.g. Class 5). | `/classes` | `classes` |
| [`sections`](../../backend/src/modules/sections) | Sections of a class in a session (5 A, 5 B), with shift and room. | `/sections` | `sections` |
| [`shifts`](../../backend/src/modules/shifts) | Morning/day shifts. | `/shifts` | `shifts` |
| [`rooms`](../../backend/src/modules/rooms) | Rooms. | `/rooms` | `rooms` |
| [`subjects`](../../backend/src/modules/subjects) | The subject catalog. | `/subjects` | `subjects` |
| [`subject-groups`](../../backend/src/modules/subject-groups) | Subject groups (science, commerce, …). | `/subject-groups`, `/subject-groups/:groupId/subjects` | `subject_group_subjects`, `subject_groups` |
| [`class-curriculum`](../../backend/src/modules/class-curriculum) | Which subjects a class takes in a session, their type and mark components. | `/class-subject-groups`, `/class-subjects`, `/class-subjects/:classSubjectId/components` | `class_subjects`, `class_subject_groups`, `class_subject_components` |
| [`teaching`](../../backend/src/modules/teaching) | Class teachers and subject teachers, effective-dated. | `/class-teachers`, `/subject-teachers` | `class_teachers`, `subject_teachers` |
| [`timetable`](../../backend/src/modules/timetable) | Periods and class timetables, publishing. | `/periods`, `/timetables` | `class_timetables`, `timetable_publications`, `periods` |
| [`holidays`](../../backend/src/modules/holidays) | Holidays (no attendance on these days). | `/holidays` | `holidays` |
| [`calendar`](../../backend/src/modules/calendar) | School events calendar. | `/` | `school_events` |
| [`rollover`](../../backend/src/modules/rollover) | Session rollover: copy the structure into the next session (background job). | `/academic-years` | — |

## Students, staff and families

| Module | What it does | URL prefixes | Tables |
| --- | --- | --- | --- |
| [`students`](../../backend/src/modules/students) | Student records: profile, photo, addresses, documents, medical, notes, status history, exports. | `/students`, `/students/:studentId/addresses`, `/students/:studentId/documents`, `/students/:studentId/emergency-contacts`, `/students/:studentId/medical-record`, `/students/:studentId/notes` | `student_notes`, `students`, `student_medical_records`, `student_status_history`, `student_addresses`, `student_emergency_contacts`, `student_documents` |
| [`student-overview`](../../backend/src/modules/student-overview) | The student 360 view composed from other modules. | `/students` | — |
| [`enrollments`](../../backend/src/modules/enrollments) | A student in a section for a session; transfers; optional subjects. | `/enrollments`, `/enrollments/:enrollmentId/subjects`, `/students` | `student_enrollments`, `enrollment_changes`, `student_subjects` |
| [`guardians`](../../backend/src/modules/guardians) | Parents/guardians and their links to students. | `/guardians`, `/students/:studentId/guardians` | `student_guardians`, `guardians` |
| [`enquiries`](../../backend/src/modules/enquiries) | Admission enquiries. | `/enquiries` | `enquiries` |
| [`promotions`](../../backend/src/modules/promotions) | End-of-year promotion batches (draft, preview, commit job, roll back). | `/promotions/batches` | `promotion_batch_items`, `promotion_batches` |
| [`imports`](../../backend/src/modules/imports) | Excel imports: students with guardians, staff, marks, opening balances. | `/imports` | `imports` |
| [`credential-slips`](../../backend/src/modules/credential-slips) | Printed sign-in slips for a section's families. | `/` | — |
| [`certificates`](../../backend/src/modules/certificates) | Certificates with QR verification, ID cards (PDF jobs). | `/`, `/public/certificates` | `certificates` |
| [`departments`](../../backend/src/modules/departments) | Staff departments. | `/departments` | `departments` |
| [`designations`](../../backend/src/modules/designations) | Staff designations (with a default role). | `/designations` | `designations` |
| [`employees`](../../backend/src/modules/employees) | Staff directory; inviting staff as users. | `/employees` | `employees` |
| [`staff-attendance`](../../backend/src/modules/staff-attendance) | Staff attendance, staff leave, substitutions. | `/` | `staff_attendance`, `staff_leaves`, `substitutions` |
| [`payroll`](../../backend/src/modules/payroll) | Salary structures, payroll runs, payslips (PDF). | `/payroll` | `salary_structures`, `payroll_runs`, `payslips` |

## Daily school life

| Module | What it does | URL prefixes | Tables |
| --- | --- | --- | --- |
| [`attendance`](../../backend/src/modules/attendance) | Student attendance registers, statuses, corrections, leave requests, reports. | `/attendance`, `/attendance/reports`, `/attendance/statuses`, `/student-leaves` | `attendance_statuses`, `student_leave_requests`, `attendance_registers`, `attendance_records`, `attendance_corrections` |
| [`homework`](../../backend/src/modules/homework) | Homework and submissions. | `/homework` | `homework`, `homework_submissions` |
| [`library`](../../backend/src/modules/library) | Books, copies, issue and return, fines. | `/library` | `library_books`, `library_copies`, `library_issues` |
| [`transport`](../../backend/src/modules/transport) | Routes, stops, students on stops, transport billing, live position. | `/transport` | `transport_routes`, `transport_stops`, `transport_assignments` |
| [`portal`](../../backend/src/modules/portal) | The family portal API (`/portal/*`): children, dashboard, attendance, results, fees, timetable, homework, leave, notices. | `/portal` | — |

## Exams and results

| Module | What it does | URL prefixes | Tables |
| --- | --- | --- | --- |
| [`exams`](../../backend/src/modules/exams) | Exam types, exams, mark sheets and their workflow, result definitions, tabulation, publishing, report cards. | `/exam-types`, `/exams`, `/mark-sheets`, `/result-definitions`, `/results` | `exam_subjects`, `mark_sheets`, `exam_types`, `marks`, `results`, `result_definitions`, `result_subjects`, `exam_subject_components`, `exams` |
| [`grading`](../../backend/src/modules/grading) | Grading systems and the pure grading engine. | `/class-grading`, `/grading-systems` | `grading_systems`, `grade_scale_items`, `class_grading` |

## Money

| Module | What it does | URL prefixes | Tables |
| --- | --- | --- | --- |
| [`fees`](../../backend/src/modules/fees) | Fee heads and structures, discounts, late fines, invoices, counter payments and receipts, adjustments, expenses, ledger, fee reports, the fee scheduler. | `/discount-types`, `/expenses`, `/fee-adjustments`, `/fee-heads`, `/fee-structures`, `/fees`, `/invoices`, `/late-fine-rules`, `/ledger`, `/payments`, `/receipts`, `/student-discounts` | `invoices`, `invoice_lines`, `adjustments`, `payments`, `payment_allocations`, `receipts`, `payment_reversals`, `billing_runs`, `late_fine_rules`, `expense_categories`, `expenses`, `ledger_entries`, `fee_structures`, `fee_structure_items`, `fee_heads`, `discount_types`, `student_discounts` |
| [`online-payments`](../../backend/src/modules/online-payments) | Online payments through a gateway (Razorpay or test): orders, checkout verification, webhooks, refunds. | `/online-payments`, `/portal/payment-orders`, `/public/payment-webhooks` | `payment_orders` |
| [`collections`](../../backend/src/modules/collections) | Events, trips and activities billed beyond the regular fee; families join or decline. | `/collections`, `/portal/children/:id/collections` | `collections`, `collection_members` |
| [`canteen`](../../backend/src/modules/canteen) | Canteen wallets: top-ups, the counter, menu, daily limits, spending alerts. | `/canteen`, `/portal/children/:id/wallet` | `wallets`, `wallet_transactions`, `canteen_items` |
| [`numbering`](../../backend/src/modules/numbering) | Per-school counters for student IDs, receipts, invoices, certificates. | — | `numbering_sequences` |

## Communication and reports

| Module | What it does | URL prefixes | Tables |
| --- | --- | --- | --- |
| [`notices`](../../backend/src/modules/notices) | Notice board with audiences, read receipts; the event dispatcher that turns events into notifications; the public school home page. | `/notices`, `/public/organizations` | `notices`, `notice_reads` |
| [`notifications`](../../backend/src/modules/notifications) | In-app notifications, email delivery job, per-school message templates, delivery log. | `/`, `/notifications` | `notifications`, `notification_templates`, `delivery_logs` |
| [`domain-events`](../../backend/src/modules/domain-events) | The event outbox (`domain_events`). | — | `domain_events` |
| [`reports`](../../backend/src/modules/reports) | Role dashboards (admin, teacher, accountant) and report exports. | `/dashboards`, `/reports` | — |

## Infrastructure

| Module | What it does | URL prefixes | Tables |
| --- | --- | --- | --- |
| [`jobs`](../../backend/src/modules/jobs) | Tracked background jobs the user waits for (`GET /jobs/:id`). | `/jobs` | `jobs` |
| [`files`](../../backend/src/modules/files) | Stored-file metadata, uploads, signed download links. | — | `files` |
| [`idempotency`](../../backend/src/modules/idempotency) | Idempotency keys so a retried request doesn't run twice. | — | `idempotency_keys` |
| [`geo`](../../backend/src/modules/geo) | Location lists (divisions, districts) for addresses. | `/public/geo` | `geo_upazilas`, `geo_divisions`, `geo_districts` |

