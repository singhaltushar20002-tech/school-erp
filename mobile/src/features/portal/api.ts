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
