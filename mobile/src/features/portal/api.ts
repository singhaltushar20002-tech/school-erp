import { queryOptions } from '@tanstack/react-query';

import type { Tone } from '@/constants/theme';
import { api } from '@/lib/api';

// The family portal (backend/src/modules/portal/). Same endpoints as the
// website; every child route answers 404 for a student not linked to the user.

export interface PortalChild {
  studentId: string;
  name: string;
  nameBn: string | null;
  admissionNumber: string;
  relation: 'guardian' | 'self';
  enrollment: {
    id: string;
    className: string;
    sectionId: string;
    sectionName: string;
    rollNo: string | null;
  } | null;
}

export type CountsAs = 'present' | 'absent' | 'late' | 'leave' | 'half_day';

export const attendanceTone: Record<CountsAs, Tone> = {
  present: 'success',
  late: 'warning',
  half_day: 'warning',
  leave: 'primary',
  absent: 'danger',
};

export interface PortalNotice {
  id: string;
  title: string;
  body: string;
  publishAt: string;
  pinned: boolean;
  read: boolean;
}

export interface AttendanceTally {
  days: number;
  present: number;
  absent: number;
  late: number;
  leave: number;
  halfDay: number;
  percentage: number | null;
}

export interface ChildDashboard {
  child: PortalChild;
  attendance: {
    today: { date: string; status: string; label: string; countsAs: CountsAs } | null;
    session: (AttendanceTally & { from: string; to: string }) | null;
  };
  upcomingExams: { id: string; name: string; startDate: string | null; endDate: string | null }[];
  dues: { outstanding: number; nextDueDate: string | null; nextDueAmount: number };
  notices: PortalNotice[];
}

export interface AttendanceMonth {
  from: string;
  to: string;
  days: { date: string; status: string; label: string; countsAs: CountsAs }[];
}

export interface PortalHomework {
  id: string;
  subjectName: string;
  title: string;
  description: string | null;
  assignedOn: string;
  dueDate: string;
  handedIn: boolean;
  submission: {
    source: 'teacher' | 'online';
    handedInAt: string;
    late: boolean;
    note: string | null;
    files: { fileId: string; name: string; url: string | null }[];
    feedback: string | null;
    grade: string | null;
    checkedAt: string | null;
  } | null;
  attachmentLinks: { fileId: string; name: string; url: string }[];
}

export type DiaryCategory =
  | 'note'
  | 'reminder'
  | 'event'
  | 'behaviour'
  | 'achievement'
  | 'health'
  | 'other';

export interface PortalDiaryNote {
  id: string;
  category: DiaryCategory;
  title: string;
  body: string;
  entryDate: string;
  authorName: string;
  needsSignature: boolean;
  allowReply: boolean;
  files: { fileId: string; name: string; url: string }[];
  seenAt: string | null;
  signerName: string | null;
  reply: string | null;
}

export type InvoiceStatus = 'open' | 'partially_paid' | 'paid' | 'cancelled';

export interface Invoice {
  id: string;
  number: string;
  period: string;
  dueDate: string;
  status: InvoiceStatus;
  netTotal: number;
  outstanding: number;
  lines: { id: string; description: string; net: number; outstanding: number; cancelled: boolean }[];
}

export interface FeeStatement {
  billed: number;
  discounts: number;
  collected: number;
  outstanding: number;
  invoices: Invoice[];
}

/** A bill can be paid online while money is still owed on it. */
export const payable = (inv: Invoice) =>
  inv.outstanding > 0 && (inv.status === 'open' || inv.status === 'partially_paid');

const child = (id: string) => `/portal/children/${encodeURIComponent(id)}`;

export const portalKeys = {
  children: ['portal', 'children'] as const,
  child: (id: string) => ['portal', 'children', id] as const,
  notices: ['portal', 'notices'] as const,
};

export const childrenQuery = () =>
  queryOptions({
    queryKey: portalKeys.children,
    queryFn: ({ signal }) => api<PortalChild[]>('/portal/children', { signal }),
  });

export const dashboardQuery = (id: string) =>
  queryOptions({
    queryKey: [...portalKeys.child(id), 'dashboard'],
    queryFn: ({ signal }) => api<ChildDashboard>(`${child(id)}/dashboard`, { signal }),
  });

export const attendanceQuery = (id: string, month: string) =>
  queryOptions({
    queryKey: [...portalKeys.child(id), 'attendance', month],
    queryFn: ({ signal }) =>
      api<AttendanceMonth>(`${child(id)}/attendance`, { signal, query: { month } }),
  });

export const homeworkQuery = (id: string) =>
  queryOptions({
    queryKey: [...portalKeys.child(id), 'homework'],
    queryFn: ({ signal }) => api<PortalHomework[]>(`${child(id)}/homework`, { signal }),
  });

export const diaryQuery = (id: string) =>
  queryOptions({
    queryKey: [...portalKeys.child(id), 'diary'],
    queryFn: ({ signal }) => api<PortalDiaryNote[]>(`${child(id)}/diary`, { signal }),
  });

export const signDiaryNote = (id: string, entryId: string, reply?: string) =>
  api<PortalDiaryNote>(`${child(id)}/diary/${encodeURIComponent(entryId)}/seen`, {
    method: 'POST',
    body: reply ? { reply } : {},
  });

export const feesQuery = (id: string) =>
  queryOptions({
    queryKey: [...portalKeys.child(id), 'fees'],
    queryFn: ({ signal }) => api<FeeStatement>(`${child(id)}/fees`, { signal }),
  });

export const noticesQuery = () =>
  queryOptions({
    queryKey: portalKeys.notices,
    queryFn: ({ signal }) =>
      api<PortalNotice[]>('/portal/notices', { signal, query: { limit: 50 } }),
  });

/** Opening a notice marks it read. */
export const openNotice = (id: string) =>
  api<PortalNotice>(`/portal/notices/${encodeURIComponent(id)}`);

// --- Online payment (backend/src/modules/online-payments/) ---------------

export interface PaymentOrder {
  id: string;
  status: 'created' | 'paid' | 'failed';
  amount: number;
  currency: string;
  /** `test` (pretend checkout) or `razorpay`. */
  gateway: string;
  checkout: Record<string, unknown> | null;
  receiptIds: string[];
  /** Paid but no longer owed: the school refunds it. */
  excess: number;
  failureReason: string | null;
}

export const paymentOptionsQuery = () =>
  queryOptions({
    queryKey: ['portal', 'payment-options'],
    queryFn: ({ signal }) =>
      api<{ enabled: boolean; gateway: string | null }>('/portal/payment-orders/options', { signal }),
    staleTime: 5 * 60_000,
  });

/** Pays these bills in full. One key per attempt makes a retry safe. */
export const createPaymentOrder = (
  body: { studentIds: string[]; invoiceIds: string[] },
  key: string,
) =>
  api<PaymentOrder>('/portal/payment-orders', {
    method: 'POST',
    body,
    headers: { 'idempotency-key': key },
  });

/** What the gateway's checkout handed back, for the server to check. */
export const verifyPaymentOrder = (id: string, payload: Record<string, unknown>) =>
  api<PaymentOrder>(`/portal/payment-orders/${encodeURIComponent(id)}/verify`, {
    method: 'POST',
    body: { payload },
  });

export interface PortalPayment {
  id: string;
  amount: number;
  channel: string;
  status: string;
  receivedAt: string;
  receiptId: string | null;
  receiptNumber: string | null;
  receiptStatus: 'valid' | 'cancelled' | null;
}

export const paymentsQuery = () =>
  queryOptions({
    queryKey: ['portal', 'payments'],
    queryFn: ({ signal }) => api<PortalPayment[]>('/portal/payments', { signal }),
  });

/** Makes the receipt PDF (a background job) and resolves with its link. */
export async function receiptPdfUrl(receiptId: string): Promise<string> {
  type Job = { id: string; status: string; downloadUrl?: string | null };
  let job = await api<Job>(`/portal/receipts/${encodeURIComponent(receiptId)}/pdf`, {
    method: 'POST',
    body: { paper: 'A4' },
  });
  for (let i = 0; i < 60 && job.status !== 'succeeded'; i++) {
    if (job.status === 'failed') throw new Error('PDF failed');
    await new Promise((r) => setTimeout(r, 1000));
    job = await api<Job>(`/jobs/${job.id}`);
  }
  if (!job.downloadUrl) throw new Error('PDF not ready');
  return job.downloadUrl;
}

// --- Homework hand-in -------------------------------------------------------

export const handInHomework = (id: string, homeworkId: string, body: { fileIds?: string[]; note?: string }) =>
  api<PortalHomework>(`${child(id)}/homework/${encodeURIComponent(homeworkId)}/hand-in`, {
    method: 'POST',
    body,
  });

export const homeworkUploadPath = (id: string) => `${child(id)}/homework/files`;

// --- Quizzes and tests ------------------------------------------------------

export type QuizState = 'upcoming' | 'open' | 'in_progress' | 'missed' | 'submitted' | 'graded';

export interface PortalQuiz {
  id: string;
  kind: 'quiz' | 'test';
  title: string;
  subjectName: string;
  opensAt: string;
  closesAt: string;
  timeLimitMinutes: number | null;
  totalMarks: number;
  state: QuizState;
  attemptId: string | null;
  score: number | null;
}

export interface QuizQuestion {
  id: string;
  type: 'single' | 'multiple' | 'true_false' | 'number' | 'short';
  text: string;
  options: { id: string; text: string }[];
  marks: number;
}

export type QuizAnswer = string[] | boolean | number | string;

export interface QuizPaper {
  attemptId: string;
  quizId: string;
  title: string;
  instructions: string | null;
  totalMarks: number;
  deadlineAt: string;
  serverNow: string;
  answers: Record<string, QuizAnswer>;
  questions: QuizQuestion[];
}

export interface QuizResult {
  quizId: string;
  title: string;
  status: 'submitted' | 'graded';
  score: number | null;
  totalMarks: number;
  submittedAt: string | null;
  answersShown: boolean;
  questions: (QuizQuestion & {
    given: QuizAnswer | null;
    awarded: number | null;
    answerKey: {
      optionIds?: string[];
      truth?: boolean;
      value?: number;
      tolerance?: number;
      accepted?: string[];
    } | null;
    explanation: string | null;
  })[];
}

export const quizzesQuery = (id: string) =>
  queryOptions({
    queryKey: [...portalKeys.child(id), 'quizzes'],
    queryFn: ({ signal }) => api<PortalQuiz[]>(`${child(id)}/quizzes`, { signal }),
  });

export const quizPaperQuery = (id: string, quizId: string) =>
  queryOptions({
    queryKey: [...portalKeys.child(id), 'quizzes', quizId, 'paper'],
    queryFn: ({ signal }) => api<QuizPaper>(`${child(id)}/quizzes/${encodeURIComponent(quizId)}/paper`, { signal }),
    retry: false,
    staleTime: Infinity,
  });

export const quizResultQuery = (id: string, quizId: string) =>
  queryOptions({
    queryKey: [...portalKeys.child(id), 'quizzes', quizId, 'result'],
    queryFn: ({ signal }) =>
      api<QuizResult>(`${child(id)}/quizzes/${encodeURIComponent(quizId)}/result`, { signal }),
  });

export const startQuiz = (id: string, quizId: string) =>
  api<QuizPaper>(`${child(id)}/quizzes/${encodeURIComponent(quizId)}/start`, { method: 'POST' });

export const saveQuizAnswers = (id: string, attemptId: string, answers: Record<string, QuizAnswer | null>) =>
  api<{ saved: number }>(`${child(id)}/quizzes/attempts/${encodeURIComponent(attemptId)}/answers`, {
    method: 'PUT',
    body: { answers },
  });

export const submitQuiz = (id: string, attemptId: string, answers: Record<string, QuizAnswer | null>) =>
  api<QuizResult>(`${child(id)}/quizzes/attempts/${encodeURIComponent(attemptId)}/submit`, {
    method: 'POST',
    body: { answers },
  });

// --- Results and timetable --------------------------------------------------

export interface ResultSummary {
  id: string;
  name: string;
  grade: string | null;
  gpa: number | null;
  passed: boolean | null;
  positionClass: number | null;
  positionSection: number | null;
  publishedAt: string | null;
}

export interface ResultDetail {
  id: string;
  name: string;
  total: number | null;
  fullMarks: number | null;
  percentage: number | null;
  gpa: number | null;
  grade: string | null;
  passed: boolean | null;
  positionSection: number | null;
  positionClass: number | null;
  remarks: string | null;
  subjects: {
    classSubjectId: string;
    subjectName: string;
    marks: number | null;
    fullMarks: number;
    grade: string | null;
    passed: boolean | null;
    absent: boolean;
    exempt?: boolean;
  }[];
}

export const resultsQuery = (id: string) =>
  queryOptions({
    queryKey: [...portalKeys.child(id), 'results'],
    queryFn: ({ signal }) =>
      api<{ blocked: boolean; results: ResultSummary[] }>(`${child(id)}/results`, { signal }),
  });

export const resultQuery = (id: string, resultId: string) =>
  queryOptions({
    queryKey: [...portalKeys.child(id), 'results', resultId],
    queryFn: ({ signal }) =>
      api<ResultDetail>(`${child(id)}/results/${encodeURIComponent(resultId)}`, { signal }),
  });

export const reportCardUrl = (id: string, resultId: string) =>
  api<{ url: string }>(`${child(id)}/results/${encodeURIComponent(resultId)}/report-card`);

export type Day = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

export interface TimetableGrid {
  section: { id: string; name: string; className: string };
  days: Day[];
  periods: { id: string; name: string; startTime: string | null; endTime: string | null }[];
  slots: {
    id: string;
    dayOfWeek: Day;
    periodId: string;
    subjectName: string;
    teacherName: string;
  }[];
  published: { at: string } | null;
}

export const timetableQuery = (id: string) =>
  queryOptions({
    queryKey: [...portalKeys.child(id), 'timetable'],
    queryFn: ({ signal }) => api<{ timetable: TimetableGrid | null }>(`${child(id)}/timetable`, { signal }),
  });

// --- Olympiads --------------------------------------------------------------

export interface PortalOlympiad {
  id: string;
  title: string;
  organiser: string;
  subject: string;
  description: string;
  website: string | null;
  examDate: string;
  registrationDeadline: string;
  /** Paise; 0 = free. */
  fee: number;
  status: 'open' | 'closed' | 'cancelled';
  files: { fileId: string; name: string; url: string }[];
  canRegister: boolean;
  registration: {
    status: 'registered' | 'withdrawn';
    registeredAt: string;
    invoiceId: string | null;
    outstanding: number;
    paid: boolean;
    paidAt: string | null;
    receiptId: string | null;
    receiptNumber: string | null;
    canWithdraw: boolean;
  } | null;
}

export const olympiadsQuery = (id: string) =>
  queryOptions({
    queryKey: [...portalKeys.child(id), 'olympiads'],
    queryFn: ({ signal }) => api<PortalOlympiad[]>(`${child(id)}/olympiads`, { signal }),
  });

export const olympiadAction = (id: string, olympiadId: string, action: 'register' | 'withdraw') =>
  api<PortalOlympiad>(`${child(id)}/olympiads/${encodeURIComponent(olympiadId)}/${action}`, {
    method: 'POST',
    body: {},
  });
