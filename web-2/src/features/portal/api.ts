import { queryOptions } from "@tanstack/react-query"

import type { AttendanceTally } from "~/features/dashboard/api"
import type { FeeStatement } from "~/features/students/api"
import type { CalendarMonth } from "~/features/calendar/api"
import type { Loan } from "~/features/library/api"
import type { TimetableGrid } from "~/features/timetable/api"
import type {
  LivePosition,
  Route as TransportRoute,
} from "~/features/transport/api"
import { apiFetch } from "~/lib/api/client"

// The guardian and student portal (backend/src/modules/portal/). Every
// child route answers 404 for a student not linked to the user.

/** `PortalChild`: a child the user may see, with their current placement. */
export interface PortalChild {
  studentId: string
  name: string
  nameBn: string | null
  admissionNumber: string
  /** `self` for a student's own account. */
  relation: "guardian" | "self"
  enrollment: {
    id: string
    academicYearId: string
    classId: string
    className: string
    sectionId: string
    sectionName: string
    rollNo: string | null
  } | null
}

/** `GET /portal/schools`: the user's other schools with children there. */
export interface PortalSchool {
  orgId: string
  slug: string
  name: string
  host: string
  children: { studentId: string; name: string; className: string | null }[]
}

export type CountsAs = "present" | "absent" | "late" | "leave" | "half_day"

export interface PortalNotice {
  id: string
  title: string
  body: string
  publishAt: string
  pinned: boolean
  read: boolean
}

/** `GET /portal/children/:id/dashboard`. Money in minor units. */
export interface ChildDashboard {
  child: PortalChild
  attendance: {
    /** Today's record, or null when the register isn't taken. */
    today: {
      date: string
      status: string
      label: string
      labelBn: string
      countsAs: CountsAs
    } | null
    /** The session so far; null without an enrollment or session dates. */
    session: (AttendanceTally & { from: string; to: string }) | null
  }
  upcomingExams: {
    id: string
    name: string
    startDate: string | null
    endDate: string | null
  }[]
  dues: {
    outstanding: number
    nextDueDate: string | null
    nextDueAmount: number
  }
  notices: PortalNotice[]
}

export const portalKeys = {
  children: ["portal", "children"] as const,
  schools: ["portal", "schools"] as const,
  dashboard: (studentId: string) =>
    ["portal", "children", studentId, "dashboard"] as const,
}

export const childrenQuery = () =>
  queryOptions({
    queryKey: portalKeys.children,
    queryFn: ({ signal }) =>
      apiFetch<PortalChild[]>("/portal/children", { signal }),
    staleTime: 5 * 60_000,
  })

/** Other schools change rarely; asked for when the menu needs them. */
export const portalSchoolsQuery = () =>
  queryOptions({
    queryKey: portalKeys.schools,
    queryFn: ({ signal }) =>
      apiFetch<PortalSchool[]>("/portal/schools", { signal }),
    staleTime: 5 * 60_000,
  })

export const childDashboardQuery = (studentId: string) =>
  queryOptions({
    queryKey: portalKeys.dashboard(studentId),
    queryFn: ({ signal }) =>
      apiFetch<ChildDashboard>(
        `/portal/children/${encodeURIComponent(studentId)}/dashboard`,
        { signal }
      ),
    staleTime: 60_000,
  })

/** A one-time sign-in code for another school; open `redirectUrl`. */
export const portalHandoff = (orgId: string) =>
  apiFetch<{ redirectUrl: string }>("/portal/handoff", {
    method: "POST",
    body: { orgId },
  })

/** The child's name in the viewer's language. */
export const childName = (
  child: Pick<PortalChild, "name" | "nameBn">,
  locale: string
) => (locale === "bn" && child.nameBn) || child.name

/**
 * The child the URL asks for (`?child=`) when the user may see them, else
 * the first one.
 */
export function selectedChild(
  children: PortalChild[],
  requested: string | null | undefined
): PortalChild | null {
  return children.find((c) => c.studentId === requested) ?? children[0] ?? null
}

// --- Child pages: attendance, leave, results, fees, notices -------------

export interface AttendanceDay {
  date: string
  status: string
  label: string
  countsAs: CountsAs
}

export interface AttendanceMonth {
  from: string
  to: string
  days: AttendanceDay[]
}

export interface PortalLeave {
  id: string
  fromDate: string
  toDate: string
  reason: string
  status: "pending" | "approved" | "rejected" | "cancelled"
  decisionNote: string | null
  createdAt: string
}

export interface PortalResultSummary {
  id: string
  name: string
  grade: string | null
  passed: boolean | null
  positionClass: number | null
  positionSection: number | null
  publishedAt: string | null
}

export interface PortalResult {
  id: string
  /** The student's name. */
  name: string
  total: number | null
  fullMarks: number | null
  percentage: number | null
  grade: string | null
  passed: boolean | null
  positionSection: number | null
  positionClass: number | null
  remarks: string | null
  subjects: {
    classSubjectId: string
    subjectName: string
    marks: number | null
    fullMarks: number
    grade: string | null
    passed: boolean | null
    absent: boolean
  }[]
}

export interface PortalPayment {
  id: string
  amount: number
  channel: string
  receivedAt: string
  receiptId: string | null
  receiptNumber: string | null
  receiptStatus: "valid" | "cancelled" | null
}

const child = (id: string) => `/portal/children/${encodeURIComponent(id)}`

export const childKeys = {
  attendance: (id: string, month: string) =>
    ["portal", "children", id, "attendance", month] as const,
  leaves: (id: string) => ["portal", "children", id, "leave"] as const,
  results: (id: string) => ["portal", "children", id, "results"] as const,
  result: (id: string, resultId: string) =>
    ["portal", "children", id, "results", resultId] as const,
  fees: (id: string) => ["portal", "children", id, "fees"] as const,
  payments: ["portal", "payments"] as const,
  notices: ["portal", "notices"] as const,
}

export const attendanceMonthQuery = (id: string, month: string) =>
  queryOptions({
    queryKey: childKeys.attendance(id, month),
    queryFn: ({ signal }) =>
      apiFetch<AttendanceMonth>(`${child(id)}/attendance`, {
        signal,
        query: { month },
      }),
  })

export const childLeavesQuery = (id: string) =>
  queryOptions({
    queryKey: childKeys.leaves(id),
    queryFn: ({ signal }) =>
      apiFetch<PortalLeave[]>(`${child(id)}/leave`, { signal }),
  })

export const applyLeave = (
  id: string,
  body: { fromDate: string; toDate?: string; reason: string }
) => apiFetch<PortalLeave>(`${child(id)}/leave`, { method: "POST", body })

export const childResultsQuery = (id: string) =>
  queryOptions({
    queryKey: childKeys.results(id),
    queryFn: ({ signal }) =>
      apiFetch<{ blocked: boolean; results: PortalResultSummary[] }>(
        `${child(id)}/results`,
        { signal }
      ),
  })

export const childResultQuery = (id: string, resultId: string) =>
  queryOptions({
    queryKey: childKeys.result(id, resultId),
    queryFn: ({ signal }) =>
      apiFetch<PortalResult>(`${child(id)}/results/${resultId}`, { signal }),
  })

/** The report card PDF's link; 404 `NO_REPORT_CARD` until it is printed. */
export const reportCardUrl = (id: string, resultId: string) =>
  apiFetch<{ url: string }>(`${child(id)}/results/${resultId}/report-card`)

export const childFeesQuery = (id: string) =>
  queryOptions({
    queryKey: childKeys.fees(id),
    queryFn: ({ signal }) =>
      apiFetch<FeeStatement>(`${child(id)}/fees`, { signal }),
  })

export const portalPaymentsQuery = () =>
  queryOptions({
    queryKey: childKeys.payments,
    queryFn: ({ signal }) =>
      apiFetch<PortalPayment[]>("/portal/payments", { signal }),
  })

// --- Canteen wallet (backend/src/modules/canteen/) ----------------------

export interface PortalWallet {
  wallet: {
    balance: number
    dailyLimit: number | null
    spentToday: number
    canSpend: number
    status: "active" | "frozen"
    low: boolean
  }
  transactions: {
    id: string
    kind: "topup" | "purchase" | "reversal" | "refund"
    amount: number
    balanceAfter: number
    description: string
    createdAt: string
    reversed: boolean
  }[]
}

export const childWalletQuery = (id: string) =>
  queryOptions({
    queryKey: ["portal", "children", id, "wallet"] as const,
    queryFn: ({ signal }) =>
      apiFetch<PortalWallet>(`${child(id)}/wallet`, { signal }),
  })

export const setChildWalletRules = (
  id: string,
  body: { dailyLimit?: number | null; status?: "active" | "frozen" }
) => apiFetch<unknown>(`${child(id)}/wallet`, { method: "PATCH", body })

/** Starts an online canteen top-up; open its checkout like a fee payment. */
export const createTopupOrder = (
  body: { studentId: string; amount: number },
  idempotencyKey: string
) =>
  apiFetch<PaymentOrder>("/portal/payment-orders/topup", {
    method: "POST",
    body,
    headers: { "idempotency-key": idempotencyKey },
  })

// --- Events, trips and activities (backend/src/modules/collections/) ----

/** Something a child is part of beyond the regular fee. */
export interface PortalCollection {
  id: string
  title: string
  description: string | null
  amount: number
  dueDate: string
  mode: "required" | "optional"
  status: "open" | "closed"
  memberStatus: "pending" | "billed" | "declined"
  invoiceId: string | null
  outstanding: number
  paid: boolean
}

export const childCollectionsQuery = (id: string) =>
  queryOptions({
    queryKey: ["portal", "children", id, "collections"] as const,
    queryFn: ({ signal }) =>
      apiFetch<PortalCollection[]>(`${child(id)}/collections`, { signal }),
  })

/** Joining bills the child; the bill then shows under Pay online. */
export const joinCollection = (id: string, collectionId: string) =>
  apiFetch<PortalCollection>(`${child(id)}/collections/${collectionId}/join`, {
    method: "POST",
  })

export const declineCollection = (id: string, collectionId: string) =>
  apiFetch<PortalCollection>(
    `${child(id)}/collections/${collectionId}/decline`,
    { method: "POST" }
  )

// --- Online payment (backend/src/modules/online-payments/) --------------

export type PaymentOrderStatus = "created" | "paid" | "failed"

/** An online payment attempt; `checkout` opens the gateway's checkout. */
export interface PaymentOrder {
  id: string
  status: PaymentOrderStatus
  amount: number
  currency: string
  /** `test` (pretend checkout) or `razorpay`. */
  gateway: string
  checkout: Record<string, unknown> | null
  receiptIds: string[]
  /** Paid but no longer owed: the school refunds it. */
  excess: number
  failureReason: string | null
}

export const paymentOptionsQuery = () =>
  queryOptions({
    queryKey: ["portal", "payment-options"] as const,
    queryFn: ({ signal }) =>
      apiFetch<{ enabled: boolean; gateway: string | null }>(
        "/portal/payment-orders/options",
        { signal }
      ),
    staleTime: 5 * 60_000,
  })

/** Pays these invoices in full. One key per attempt makes a retry safe. */
export const createPaymentOrder = (
  body: { studentIds: string[]; invoiceIds: string[] },
  idempotencyKey: string
) =>
  apiFetch<PaymentOrder>("/portal/payment-orders", {
    method: "POST",
    body,
    headers: { "idempotency-key": idempotencyKey },
  })

/** What the gateway's checkout handed back. */
export const verifyPaymentOrder = (
  id: string,
  payload: Record<string, unknown>
) =>
  apiFetch<PaymentOrder>(`/portal/payment-orders/${id}/verify`, {
    method: "POST",
    body: { payload },
  })

export const portalNoticesQuery = () =>
  queryOptions({
    queryKey: childKeys.notices,
    queryFn: async ({ signal }) =>
      apiFetch<PortalNotice[]>("/portal/notices", {
        signal,
        query: { limit: 50 },
      }),
  })

/** A receipt PDF for the family (a job); resolves with the link. */
export async function portalReceiptUrl(receiptId: string): Promise<string> {
  type Job = { id: string; status: string; downloadUrl?: string | null }
  let job = await apiFetch<Job>(`/portal/receipts/${receiptId}/pdf`, {
    method: "POST",
    body: { paper: "A4" },
  })
  for (let i = 0; i < 60 && job.status !== "succeeded"; i++) {
    if (job.status === "failed") throw new Error("PDF failed")
    await new Promise((r) => setTimeout(r, 1000))
    job = await apiFetch<Job>(`/jobs/${job.id}`)
  }
  if (!job.downloadUrl) throw new Error("PDF not ready")
  return job.downloadUrl
}

export interface PortalHomework {
  id: string
  subjectName: string
  title: string
  description: string | null
  assignedOn: string
  dueDate: string
  handedIn: boolean
  submission: {
    source: "teacher" | "online"
    handedInAt: string
    late: boolean
    note: string | null
    files: { fileId: string; name: string; url: string | null }[]
    feedback: string | null
    grade: string | null
    checkedAt: string | null
  } | null
  attachmentLinks: { fileId: string; name: string; url: string }[]
}

/** A file of the child's work, to hand in. */
export const uploadHomeworkWork = async (id: string, file: File) => {
  const form = new FormData()
  form.append("file", file)
  return apiFetch<{ fileId: string }>(`${child(id)}/homework/files`, {
    method: "POST",
    body: form,
  })
}

/** Hands the homework in online (again, until the teacher has checked it). */
export const handInHomework = (
  id: string,
  homeworkId: string,
  body: { fileIds?: string[]; note?: string }
) =>
  apiFetch<PortalHomework>(`${child(id)}/homework/${homeworkId}/hand-in`, {
    method: "POST",
    body,
  })

export interface PortalStudyMaterial {
  id: string
  subjectName: string
  kind:
    "worksheet" | "assignment" | "test_paper" | "notes" | "syllabus" | "other"
  title: string
  description: string | null
  files: { fileId: string; name: string; url: string | null }[]
  createdAt: string
}

export const childStudyMaterialsQuery = (id: string) =>
  queryOptions({
    queryKey: ["portal", "children", id, "study-materials"] as const,
    queryFn: ({ signal }) =>
      apiFetch<PortalStudyMaterial[]>(`${child(id)}/study-materials`, {
        signal,
      }),
  })

export const childHomeworkQuery = (id: string) =>
  queryOptions({
    queryKey: ["portal", "children", id, "homework"] as const,
    queryFn: ({ signal }) =>
      apiFetch<PortalHomework[]>(`${child(id)}/homework`, { signal }),
  })

export const childTimetableQuery = (id: string) =>
  queryOptions({
    queryKey: ["portal", "children", id, "timetable"] as const,
    queryFn: ({ signal }) =>
      apiFetch<{ timetable: TimetableGrid | null }>(`${child(id)}/timetable`, {
        signal,
      }),
  })

export const childCalendarQuery = (id: string, month: string) =>
  queryOptions({
    queryKey: ["portal", "children", id, "calendar", month] as const,
    queryFn: ({ signal }) =>
      apiFetch<CalendarMonth>(`${child(id)}/calendar`, {
        signal,
        query: { month },
      }),
  })

export const childTransportQuery = (id: string) =>
  queryOptions({
    queryKey: ["portal", "children", id, "transport"] as const,
    queryFn: ({ signal }) =>
      apiFetch<{
        transport: {
          route: TransportRoute
          stopId: string
          live: LivePosition
        } | null
      }>(`${child(id)}/transport`, { signal }),
    refetchInterval: 30_000,
  })

export const childLibraryQuery = (id: string) =>
  queryOptions({
    queryKey: ["portal", "children", id, "library"] as const,
    queryFn: ({ signal }) =>
      apiFetch<Loan[]>(`${child(id)}/library`, { signal }),
  })

// --- Quizzes and tests ----------------------------------------------------

export type PortalQuizState =
  "upcoming" | "open" | "in_progress" | "missed" | "submitted" | "graded"

export interface PortalQuiz {
  id: string
  kind: "quiz" | "test"
  title: string
  subjectName: string
  opensAt: string
  closesAt: string
  timeLimitMinutes: number | null
  totalMarks: number
  state: PortalQuizState
  attemptId: string | null
  score: number | null
}

export interface PortalQuizQuestion {
  id: string
  type: "single" | "multiple" | "true_false" | "number" | "short"
  text: string
  options: { id: string; text: string }[]
  marks: number
}

export type PortalAnswer = string[] | boolean | number | string

export interface PortalQuizPaper {
  attemptId: string
  quizId: string
  title: string
  instructions: string | null
  totalMarks: number
  deadlineAt: string
  serverNow: string
  answers: Record<string, PortalAnswer>
  questions: PortalQuizQuestion[]
}

export interface PortalQuizResult {
  quizId: string
  title: string
  status: "submitted" | "graded"
  score: number | null
  totalMarks: number
  submittedAt: string | null
  answersShown: boolean
  questions: (PortalQuizQuestion & {
    given: PortalAnswer | null
    awarded: number | null
    answerKey: {
      optionIds?: string[]
      truth?: boolean
      value?: number
      tolerance?: number
      accepted?: string[]
    } | null
    explanation: string | null
  })[]
}

export const childQuizzesQuery = (id: string) =>
  queryOptions({
    queryKey: ["portal", "children", id, "quizzes"] as const,
    queryFn: ({ signal }) =>
      apiFetch<PortalQuiz[]>(`${child(id)}/quizzes`, { signal }),
  })

export const childQuizPaperQuery = (id: string, quizId: string) =>
  queryOptions({
    queryKey: ["portal", "children", id, "quizzes", quizId, "paper"] as const,
    queryFn: ({ signal }) =>
      apiFetch<PortalQuizPaper>(`${child(id)}/quizzes/${quizId}/paper`, {
        signal,
      }),
    retry: false,
    staleTime: Infinity,
  })

export const childQuizResultQuery = (id: string, quizId: string) =>
  queryOptions({
    queryKey: ["portal", "children", id, "quizzes", quizId, "result"] as const,
    queryFn: ({ signal }) =>
      apiFetch<PortalQuizResult>(`${child(id)}/quizzes/${quizId}/result`, {
        signal,
      }),
  })

export const startQuiz = (id: string, quizId: string) =>
  apiFetch<PortalQuizPaper>(`${child(id)}/quizzes/${quizId}/start`, {
    method: "POST",
  })

export const saveQuizAnswers = (
  id: string,
  attemptId: string,
  answers: Record<string, PortalAnswer | null>
) =>
  apiFetch<{ saved: number }>(
    `${child(id)}/quizzes/attempts/${attemptId}/answers`,
    { method: "PUT", body: { answers } }
  )

export const submitQuiz = (
  id: string,
  attemptId: string,
  answers: Record<string, PortalAnswer | null>
) =>
  apiFetch<PortalQuizResult>(
    `${child(id)}/quizzes/attempts/${attemptId}/submit`,
    { method: "POST", body: { answers } }
  )

// --- School diary ---------------------------------------------------------

export interface PortalDiaryNote {
  id: string
  category:
    | "note"
    | "reminder"
    | "event"
    | "behaviour"
    | "achievement"
    | "health"
    | "other"
  title: string
  body: string
  entryDate: string
  authorName: string
  needsSignature: boolean
  allowReply: boolean
  files: { fileId: string; name: string; url: string }[]
  seenAt: string | null
  signerName: string | null
  reply: string | null
}

export const childDiaryQuery = (id: string) =>
  queryOptions({
    queryKey: ["portal", "children", id, "diary"] as const,
    queryFn: ({ signal }) =>
      apiFetch<PortalDiaryNote[]>(`${child(id)}/diary`, { signal }),
  })

/** Signs the note as seen (once), with an optional reply. */
export const signDiaryNote = (id: string, entryId: string, reply?: string) =>
  apiFetch<PortalDiaryNote>(`${child(id)}/diary/${entryId}/seen`, {
    method: "POST",
    body: reply ? { reply } : {},
  })

// --- Olympiads --------------------------------------------------------------

export interface PortalOlympiad {
  id: string
  title: string
  organiser: string
  subject: string
  description: string
  website: string | null
  examDate: string
  registrationDeadline: string
  /** Minor units; 0 = free. */
  fee: number
  status: "open" | "closed" | "cancelled"
  files: { fileId: string; name: string; url: string }[]
  canRegister: boolean
  registration: {
    status: "registered" | "withdrawn"
    registeredAt: string
    invoiceId: string | null
    outstanding: number
    paid: boolean
    /** When the fee was settled, and the receipt that settled it. */
    paidAt: string | null
    receiptId: string | null
    receiptNumber: string | null
    canWithdraw: boolean
  } | null
}

export const childOlympiadsQuery = (id: string) =>
  queryOptions({
    queryKey: ["portal", "children", id, "olympiads"] as const,
    queryFn: ({ signal }) =>
      apiFetch<PortalOlympiad[]>(`${child(id)}/olympiads`, { signal }),
  })

export const olympiadRegistration = (
  id: string,
  olympiadId: string,
  action: "register" | "withdraw"
) =>
  apiFetch<PortalOlympiad>(`${child(id)}/olympiads/${olympiadId}/${action}`, {
    method: "POST",
    body: {},
  })
