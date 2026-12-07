# 04 · Users and roles

There are **three kinds of people** in the system, and they never share a
sign-in:

```mermaid
flowchart TB
    U[(users<br/>one global account per person)]
    U --> PT[Platform team<br/>users.platform_role]
    U --> SM[School members<br/>memberships + user_roles]
    SM --> ST[Staff<br/>admin, principal, accountant,<br/>receptionist, teacher, class teacher,<br/>librarian, committee member, custom roles]
    SM --> PR[Families<br/>guardian · student<br/>portal only]
    PT --> CON[Admin console<br/>admin.localhost]
    ST --> DASH[School dashboard<br/>school.localhost/dashboard]
    PR --> PORT[Portal<br/>school.localhost/student]
```

| Kind | Signs in at | Decided by | Can do |
| --- | --- | --- | --- |
| Platform team | `admin.<domain>` | `users.platform_role` | Create and manage schools, plans, limits, platform staff, platform audit log |
| School staff | `<school>.<domain>` | `memberships` (active, school admin flag) + `user_roles` | Whatever their roles' permission keys allow, in that school only |
| Parents and students | `<school>.<domain>` (portal) | the `guardian` or `student` role (`portal:access`) | See and pay for **their own** children only |

One person can be all three (for example a teacher whose child studies in
the same school, and who also works at a second school). Their account
(`users`) is shared; each school membership is separate.

## Platform roles (admin console)

Stored on `users.platform_role`. Defined in
[`common/auth/platform-permissions.ts`](../../backend/src/common/auth/platform-permissions.ts).

| Role | Can do |
| --- | --- |
| `super_admin` | Everything, including adding, changing and removing platform staff |
| `admin` | Everything except managing platform staff (so nobody can promote themselves) |
| `support` | Read everything; resend a school owner's activation link (never sees the token) |
| `developer` | Read only |
| `user` | No console (every normal account) |

Rules: nobody changes their own role or status; the last active super admin
can't be demoted or removed; a role change signs that person out
everywhere.

## School roles

Every school starts with these **system roles** (seeded when the school is
created, [`rbac/system-roles.seed.ts`](../../backend/src/modules/rbac/system-roles.seed.ts)).
A school can edit them, clone them into custom roles, or create new ones
(Settings → Roles). A person can hold several roles; they get the union of
the keys.

| Role | Description | Scope |
| --- | --- | --- |
| `admin` | Full school administrator (every staff key) | Whole school |
| `principal` | Runs academics and students; reads settings, HR and finance summaries | Whole school |
| `accountant` | Fees and finance, canteen; reads students and staff | Whole school |
| `receptionist` | Front desk: admissions, student records and fee collection | Whole school |
| `teacher` | Teaching staff, limited to the sections and subjects they teach | Assigned only |
| `class_teacher` | A teacher who also manages the students of their own section | Assigned only |
| `librarian` | Library management; reads students | Whole school |
| `committee_member` | Managing committee: read-only settings, academic setup and reports | Whole school |
| `guardian` | Parent or guardian (portal only) | Own children |
| `student` | Student (portal only) | Self |

### How a permission check works

```mermaid
flowchart TB
    R[Request with tenant token] --> A{Membership active<br/>in this school?}
    A -- no --> X1[401 / 403]
    A -- yes --> B{School admin?<br/>memberships.is_admin}
    B -- yes --> OK[Allowed]
    B -- no --> C{Any of the user's roles<br/>holds one required key?}
    C -- no --> X2[403 FORBIDDEN]
    C -- yes --> D{Key's scope is 'assigned'?<br/>teacher roles}
    D -- no --> OK
    D -- yes --> E{Section / subject is one<br/>they teach today?}
    E -- yes --> OK
    E -- no --> X3[404 for that student or section]
```

- **School admin** (`memberships.is_admin`) skips key checks. The owner who
  created or activated the school is a school admin.
- **No escalation:** outside school admins, nobody can create or assign a
  role with keys they don't hold themselves.
- **Families** hold only `portal:access`, so every staff endpoint refuses
  them; every portal endpoint checks the child is theirs.
- **Plans** are checked too: a key doesn't help if the school's plan lacks
  the module (403 `MODULE_NOT_IN_PLAN`).

### Plans and modules

Plans (`plans` table, [`plans/plans.catalog.ts`](../../backend/src/modules/plans/plans.catalog.ts)):
**Free, Basic, Standard, Premium**. Each plan lists the modules it includes
(`sis`, `attendance`, `notices`, `results`, `fees`, `report_cards`, `portal`,
`sms`, `hr`, `timetable`, `lms`, `library`, `custom_roles`, `custom_domain`,
`transport`, …) and limits (students, storage, users, admins). A running
trial gets Standard. The platform team can add modules or raise limits for
one school.

## Who can do what: full permission matrix

Generated from the built-in roles. Schools may change their own copies, so
treat this as the starting point. Admin has every staff key; parents and
students have only `portal:access`.

| Permission key | Admin | Princ. | Acct. | Recep. | Teach. | Cl. T. | Lib. | Comm. | Parent | Stud. |
| --- | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| `users:read` | ✓ |  |  |  |  |  |  |  |  |  |
| `users:create` | ✓ |  |  |  |  |  |  |  |  |  |
| `users:update` | ✓ |  |  |  |  |  |  |  |  |  |
| `users:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `students:read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |
| `students:create` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |
| `students:update` | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |
| `students:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `students:import` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |
| `students:export` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `id_cards:print` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |
| `student_documents:read` | ✓ | ✓ |  | ✓ | ✓ | ✓ |  |  |  |  |
| `student_documents:create` | ✓ | ✓ |  | ✓ |  | ✓ |  |  |  |  |
| `student_documents:update` | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |
| `student_documents:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `student_medical:read` | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |
| `student_medical:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `student_medical:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `student_medical:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `student_notes:read` | ✓ | ✓ |  |  | ✓ | ✓ |  |  |  |  |
| `student_notes:create` | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |
| `student_notes:update` | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |
| `student_notes:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `student_notes:read_sensitive` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `certificates:read` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |
| `certificates:issue` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |
| `certificates:revoke` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `departments:read` | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |
| `departments:create` | ✓ |  |  |  |  |  |  |  |  |  |
| `departments:update` | ✓ |  |  |  |  |  |  |  |  |  |
| `departments:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `designations:read` | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |
| `designations:create` | ✓ |  |  |  |  |  |  |  |  |  |
| `designations:update` | ✓ |  |  |  |  |  |  |  |  |  |
| `designations:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `employees:read` | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |
| `employees:create` | ✓ |  |  |  |  |  |  |  |  |  |
| `employees:update` | ✓ |  |  |  |  |  |  |  |  |  |
| `employees:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `employees:import` | ✓ |  |  |  |  |  |  |  |  |  |
| `guardians:read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |  |
| `guardians:create` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |
| `guardians:update` | ✓ | ✓ |  | ✓ |  | ✓ |  |  |  |  |
| `guardians:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `academic_years:read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |
| `academic_years:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `academic_years:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `academic_years:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `academic_years:rollover` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `terms:read` | ✓ | ✓ |  |  | ✓ | ✓ |  | ✓ |  |  |
| `terms:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `terms:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `terms:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `shifts:read` | ✓ | ✓ |  |  | ✓ | ✓ |  | ✓ |  |  |
| `shifts:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `shifts:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `shifts:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `rooms:read` | ✓ | ✓ |  |  | ✓ | ✓ |  | ✓ |  |  |
| `rooms:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `rooms:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `rooms:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `classes:read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |
| `classes:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `classes:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `classes:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `sections:read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |
| `sections:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `sections:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `sections:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `subjects:read` | ✓ | ✓ |  |  | ✓ | ✓ |  | ✓ |  |  |
| `subjects:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `subjects:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `subjects:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `subject_groups:read` | ✓ | ✓ |  |  | ✓ | ✓ |  | ✓ |  |  |
| `subject_groups:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `subject_groups:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `subject_groups:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `class_subjects:read` | ✓ | ✓ |  |  | ✓ | ✓ |  | ✓ |  |  |
| `class_subjects:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `class_subjects:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `class_subjects:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `class_subject_groups:read` | ✓ | ✓ |  |  | ✓ | ✓ |  | ✓ |  |  |
| `class_subject_groups:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `class_subject_groups:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `class_subject_groups:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `enrollments:read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |
| `enrollments:create` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |
| `enrollments:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `enrollments:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `enrollments:override_capacity` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `student_subjects:read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |  |
| `student_subjects:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `student_subjects:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `class_teachers:read` | ✓ | ✓ |  |  | ✓ | ✓ |  | ✓ |  |  |
| `class_teachers:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `class_teachers:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `class_teachers:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `subject_teachers:read` | ✓ | ✓ |  |  | ✓ | ✓ |  | ✓ |  |  |
| `subject_teachers:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `subject_teachers:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `subject_teachers:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `periods:read` | ✓ |  |  |  |  |  |  |  |  |  |
| `periods:create` | ✓ |  |  |  |  |  |  |  |  |  |
| `periods:update` | ✓ |  |  |  |  |  |  |  |  |  |
| `periods:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `timetables:read` | ✓ |  |  |  |  |  |  |  |  |  |
| `timetables:create` | ✓ |  |  |  |  |  |  |  |  |  |
| `timetables:update` | ✓ |  |  |  |  |  |  |  |  |  |
| `timetables:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `promotions:read` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `promotions:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `promotions:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `promotions:commit` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `attendance:read` | ✓ | ✓ |  |  | ✓ | ✓ |  |  |  |  |
| `attendance:take` | ✓ | ✓ |  |  | ✓ | ✓ |  |  |  |  |
| `attendance:edit_locked` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `attendance_statuses:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `attendance_statuses:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `attendance_statuses:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `holidays:read` | ✓ | ✓ |  |  | ✓ | ✓ |  | ✓ |  |  |
| `holidays:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `holidays:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `holidays:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `student_leaves:read` | ✓ | ✓ |  |  | ✓ | ✓ |  |  |  |  |
| `student_leaves:create` | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |
| `student_leaves:approve` | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |
| `grading_systems:read` | ✓ | ✓ |  |  | ✓ | ✓ |  |  |  |  |
| `grading_systems:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `grading_systems:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `grading_systems:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `exams:read` | ✓ | ✓ |  |  | ✓ | ✓ |  | ✓ |  |  |
| `exams:create` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `exams:update` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `exams:delete` | ✓ |  |  |  |  |  |  |  |  |  |
| `results:read` | ✓ | ✓ |  |  | ✓ | ✓ |  |  |  |  |
| `results:enter` | ✓ |  |  |  | ✓ | ✓ |  |  |  |  |
| `results:verify` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `results:approve` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `results:publish` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `results:reopen` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `results:remarks` | ✓ |  |  |  |  | ✓ |  |  |  |  |
| `report_cards:print` | ✓ | ✓ |  |  |  | ✓ |  |  |  |  |
| `fees:read` | ✓ | ✓ | ✓ | ✓ |  | ✓ |  | ✓ |  |  |
| `fees:setup` | ✓ |  | ✓ |  |  |  |  |  |  |  |
| `fees:bill` | ✓ |  | ✓ |  |  |  |  |  |  |  |
| `fees:collect` | ✓ |  | ✓ | ✓ |  |  |  |  |  |  |
| `fees:cancel_receipt` | ✓ |  | ✓ |  |  |  |  |  |  |  |
| `fees:adjust` | ✓ |  | ✓ |  |  |  |  |  |  |  |
| `fees:approve_waiver` | ✓ |  | ✓ |  |  |  |  |  |  |  |
| `expenses:manage` | ✓ |  | ✓ |  |  |  |  |  |  |  |
| `ledger:read` | ✓ | ✓ | ✓ |  |  |  |  | ✓ |  |  |
| `notices:read` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |  |  |
| `notices:manage` | ✓ | ✓ |  | ✓ | ✓ | ✓ |  |  |  |  |
| `communication:read` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `communication:manage` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `events:manage` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |
| `homework:read` | ✓ | ✓ |  |  | ✓ | ✓ |  |  |  |  |
| `homework:manage` | ✓ |  |  |  | ✓ | ✓ |  |  |  |  |
| `enquiries:read` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |
| `enquiries:manage` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |
| `staff_attendance:manage` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |
| `staff_leaves:approve` | ✓ | ✓ |  |  |  |  |  |  |  |  |
| `substitutions:manage` | ✓ | ✓ |  | ✓ |  |  |  |  |  |  |
| `transport:read` | ✓ | ✓ | ✓ | ✓ |  |  |  |  |  |  |
| `transport:manage` | ✓ |  |  | ✓ |  |  |  |  |  |  |
| `library:read` | ✓ | ✓ |  |  |  |  | ✓ |  |  |  |
| `library:manage` | ✓ |  |  |  |  |  | ✓ |  |  |  |
| `canteen:sell` | ✓ |  | ✓ |  |  |  |  |  |  |  |
| `canteen:manage` | ✓ |  | ✓ |  |  |  |  |  |  |  |
| `payroll:read` | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |
| `payroll:manage` | ✓ |  | ✓ |  |  |  |  |  |  |  |
| `dashboard_admin:read` | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |
| `dashboard_teacher:read` | ✓ |  |  |  | ✓ | ✓ |  |  |  |  |
| `dashboard_accountant:read` | ✓ | ✓ | ✓ |  |  |  |  |  |  |  |
| `domains:read` | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |
| `domains:manage` | ✓ |  |  |  |  |  |  |  |  |  |
| `roles:read` | ✓ |  |  |  |  |  |  |  |  |  |
| `roles:manage` | ✓ |  |  |  |  |  |  |  |  |  |
| `roles:assign` | ✓ |  |  |  |  |  |  |  |  |  |
| `audit:read` | ✓ |  |  |  |  |  |  |  |  |  |
| `settings:read` | ✓ | ✓ |  |  |  |  |  | ✓ |  |  |
| `settings:update` | ✓ |  |  |  |  |  |  |  |  |  |
| `onboarding:manage` | ✓ |  |  |  |  |  |  |  |  |  |
| `portal:access` |  |  |  |  |  |  |  |  | ✓ | ✓ |

