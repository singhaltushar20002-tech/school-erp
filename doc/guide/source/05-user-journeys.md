# 05 · User journeys

What each kind of user does, step by step, with the screens and API calls
behind each step. Screen paths are on the school's address
(`greenfield.localhost:3000/...`) unless marked otherwise.

## 1. A new school comes on board

Two ways in: the platform team creates the school, or a school signs up
itself.

```mermaid
flowchart TB
    subgraph A[Created by the platform team]
        A1[Admin console → Schools → Add school<br/>name, web address, plan, owner email] --> A2[POST /organizations<br/>organization + system roles + owner membership<br/>+ activation token, in one transaction]
        A2 --> A3[Activation email to the owner]
        A3 --> A4[Owner opens the link → sets a password<br/>POST /auth/activate]
    end
    subgraph B[Self-serve sign-up]
        B1[Marketing site → Sign up<br/>POST /public/signup] --> B2[Verify email<br/>POST /public/signup/verify]
        B2 --> B3[School created on a 30-day trial]
    end
    A4 --> O
    B3 --> O
    O[First sign-in → onboarding checklist<br/>/onboarding] --> O1[Apply templates: classes and subjects,<br/>grading, fee heads, holidays]
    O1 --> O2[Academic setup: session, classes,<br/>sections, subjects, teachers]
    O2 --> O3[Import students and guardians from Excel<br/>/dashboard/students/import]
    O3 --> O4[Fee setup: heads, structures, late fines<br/>/dashboard/fees/setup]
    O4 --> O5[Invite staff: Users → Invite, or Staff → invite<br/>activation email or printed password slip]
    O5 --> O6[Print family sign-in slips per section<br/>parents get phone + temporary password]
    O6 --> D[School is live]
```

The trial ends after 30 days unless the platform team makes the school
active (Schools → school → **Make active**) or changes its plan.

## 2. A teacher's day

```mermaid
flowchart LR
    T0[Sign in<br/>/login] --> T1[Dashboard<br/>today's classes]
    T1 --> T2[Attendance → take register<br/>for my section]
    T2 --> T3[PUT /attendance/sections/:id<br/>holiday or locked day refused]
    T3 --> T4[(attendance_registers<br/>attendance_records)]
    T3 --> T5[(domain_events<br/>attendance.submitted)]
    T1 --> T6[Homework → set work]
    T1 --> T7[Exams → enter marks<br/>for subjects I teach]
    T1 --> T8[Leave requests from parents<br/>approve / reject]
```

A teacher only sees the sections and subjects they are assigned to today
(`class_teachers`, `subject_teachers`).

## 3. Fees: from bill to receipt

```mermaid
flowchart TB
    F0[Fee setup: heads + structures per class] --> F1[Scheduler, hourly:<br/>on the billing day, bill every student]
    F1 --> F2[(invoices + invoice_lines)]
    F2 --> F3{Paid by the due date?}
    F3 -- no --> F4[Late fine added after the grace days]
    F3 -- no --> F5[Due reminder to the family<br/>on the reminder days]
    F5 --> P{How does the family pay?}
    P -- at the school office --> C1[Fees → Collect fees<br/>POST /payments]
    P -- online --> C2[Portal → Fees → Pay online<br/>Razorpay checkout]
    C1 --> R[Payment allocated to the oldest dues<br/>receipt number, ledger entry, audit]
    C2 --> R
    R --> N[Family notified: Payment received]
    R --> L[Reports: Payments, Dues and defaulters, Ledger]
```

Extra bills (a fine, a missed admission fee) are made by hand under
Invoices. Discounts and waivers wait for approval (`fees:approve_waiver`).

## 4. Exams and results

```mermaid
flowchart LR
    E1[Exam setup<br/>exam type, subjects, full marks] --> E2[Mark sheets<br/>one per subject and section]
    E2 --> E3[Teachers enter marks<br/>Draft]
    E3 --> E4[Submit]
    E4 --> E5{Verify step on?}
    E5 -- yes --> E6[Verified]
    E5 -- no --> E7
    E6 --> E7[Approved<br/>read-only]
    E7 --> E8[Tabulate results<br/>background job, grading engine]
    E8 --> E9[Publish]
    E9 --> E10[Families notified<br/>results in the portal]
    E9 --> E11[Report cards<br/>PDF job]
```

## 5. A parent

```mermaid
flowchart TB
    G0[Gets a sign-in slip or invitation<br/>phone + temporary password] --> G1[Signs in at the school address<br/>changes the password]
    G1 --> G2[Portal home /student<br/>picks a child]
    G2 --> G3[Attendance, homework,<br/>timetable, results, notices]
    G2 --> G4[Fees: see bills and receipts<br/>Pay online → Razorpay]
    G2 --> G5[Events and trips: Join or No thanks<br/>joining adds a bill → pay]
    G2 --> G6[Canteen: add money online,<br/>set a daily limit, freeze, see purchases]
    G2 --> G7[Apply for leave for the child]
    N[Notifications: fees due, payment received,<br/>results out, new event, canteen spend, low balance] -.-> G1
```

A parent only ever sees children linked to their guardian record
(`student_guardians`); any other student answers 404.

## 6. A student

Signs in at the same school address (if the school gave students
accounts) and sees their own attendance, homework, timetable, results and
notices. Same portal, no other children.

## 7. The canteen counter

```mermaid
flowchart LR
    K1[Counter → scan ID card<br/>or type admission number] --> K2[Wallet: balance,<br/>can spend today]
    K2 --> K3[Tap items / add other item]
    K3 --> K4{Enough balance,<br/>within daily limit,<br/>not frozen?}
    K4 -- no --> K5[Refused, nothing charged]
    K4 -- yes --> K6[POST /canteen/sales<br/>wallet_transactions purchase]
    K6 --> K7[Parent notified: what was bought,<br/>balance left; low-balance alert once]
    K6 --> K8[Undo today's sale if wrong]
```

Money comes in from parents online or as cash/UPI at the office
(Canteen → Wallets → Add money).

## 8. Events, trips and activities

```mermaid
flowchart LR
    V1[Fees → Events and trips → New<br/>amount, pay-by date, classes] --> V2{Who pays?}
    V2 -- Everyone --> V3[Open and bill:<br/>every student gets an invoice]
    V2 -- Those who join --> V4[Open: families notified,<br/>Join or No thanks in the portal]
    V4 --> V5[Joining creates the invoice]
    V3 --> V6[Pay online or at the office]
    V5 --> V6
    V6 --> V7[Staff see who paid,<br/>remind unpaid, stop joining, call it off]
```

## 9. End of the school year

```mermaid
flowchart LR
    Y1[Promotions: draft a batch<br/>per class] --> Y2[Preview, override<br/>pass / detain / leave]
    Y2 --> Y3["Commit (background job)<br/>new enrollments next session"]
    Y3 --> Y4[Can roll back within 24 hours]
    Y5[Session rollover:<br/>copy sections, subjects,<br/>fee structures to the new session] --> Y6[Mark the new session current]
```

## 10. The platform team

```mermaid
flowchart LR
    P1[admin.localhost → sign in] --> P2[Overview: schools, students, revenue]
    P2 --> P3[Schools: add, suspend, reactivate,<br/>make active, extend trial]
    P3 --> P4[Change plan, add modules,<br/>raise limits, resend owner link]
    P2 --> P5[Plans: prices in INR, modules, limits]
    P2 --> P6[Platform team: add staff,<br/>set console role, block]
    P2 --> P7[Audit log: every platform action and sign-in]
```
