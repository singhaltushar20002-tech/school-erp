import { queryOptions, useQuery } from '@tanstack/react-query';

import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

// Staff endpoints (teachers, the director). Every list is already limited
// to what the signed-in person may see (their sections for teachers).

// --- Who may do what -------------------------------------------------------

export const meQuery = () =>
  queryOptions({
    queryKey: ['me'],
    queryFn: ({ signal }) => api<{ permissions: string[]; isAdmin: boolean }>('/auth/me', { signal }),
    staleTime: 5 * 60_000,
  });

/** `can('homework:manage')`; school admins can do everything. Only hides UI: the server decides. */
export function usePermissions() {
  const { session } = useAuth();
  const me = useQuery({ ...meQuery(), enabled: session !== null });
  const isAdmin = session?.user.isAdmin === true || me.data?.isAdmin === true;
  const perms = new Set(me.data?.permissions ?? []);
  return {
    ready: isAdmin || me.data !== undefined,
    can: (key: string) => isAdmin || perms.has(key),
  };
}

// --- Dashboards --------------------------------------------------------------

export type RegisterState = 'submitted' | 'pending' | 'holiday';

export interface SectionDay {
  sectionId: string;
  sectionName: string;
  className: string;
  status: RegisterState;
  holiday: string | null;
  submittedAt: string | null;
  takenBy: string | null;
}

export interface TeacherDashboard {
  date: string;
  sections: SectionDay[];
  pendingAttendance: number;
  pendingMarkSheets: { id: string; subjectName: string; sectionName: string }[];
}

export interface Tally {
  days: number;
  present: number;
  absent: number;
  late: number;
  leave: number;
  percentage: number | null;
}

export interface AdminDashboard {
  date: string;
  enrollment: { total: number };
  attendanceToday:
    | (Tally & {
        enrolled: number;
        sections: number;
        submitted: number;
        byClass: { classId: string; className: string; percentage: number | null; submitted: number; sections: number }[];
      })
    | null;
  collection: {
    today: { payments: number; total: number };
    monthToDate: { payments: number; total: number };
  };
  dues: { students: number; outstanding: number };
  staff: { active: number };
  defaulters?: { students: number; over60: number };
  absentToday?: {
    count: number;
    students: { studentId: string; name: string; className: string; sectionName: string; rollNo: string | null }[];
  };
  admissions?: { count: number };
  upcoming: { kind: 'holiday' | 'exam'; title: string; date: string; endDate: string | null }[];
}

export const teacherDashboardQuery = () =>
  queryOptions({
    queryKey: ['dashboards', 'teacher'],
    queryFn: ({ signal }) => api<TeacherDashboard>('/dashboards/teacher', { signal }),
  });

export const adminDashboardQuery = () =>
  queryOptions({
    queryKey: ['dashboards', 'admin'],
    queryFn: ({ signal }) => api<AdminDashboard>('/dashboards/admin', { signal }),
  });

// --- Attendance ----------------------------------------------------------------

export const ATTENDANCE_CODES = ['present', 'absent', 'late', 'leave'] as const;
export type AttendanceCode = (typeof ATTENDANCE_CODES)[number];

export interface RosterStudent {
  enrollmentId: string;
  studentId: string;
  name: string;
  rollNo: string | null;
  status: string;
  onLeave: boolean;
  recorded: boolean;
  active: boolean;
}

export interface Roster {
  section: { id: string; name: string; className: string };
  date: string;
  dayOff: string | null;
  locked: boolean;
  register: { id: string; submittedAt: string | null } | null;
  students: RosterStudent[];
}

export const submissionStatusQuery = (date: string) =>
  queryOptions({
    queryKey: ['attendance', 'status', date],
    queryFn: ({ signal }) =>
      api<{ date: string; weekend: boolean; rows: SectionDay[] }>('/attendance/submission-status', {
        signal,
        query: { date },
      }),
  });

export const rosterQuery = (sectionId: string, date: string) =>
  queryOptions({
    queryKey: ['attendance', 'roster', sectionId, date],
    queryFn: ({ signal }) =>
      api<Roster>(`/attendance/sections/${encodeURIComponent(sectionId)}`, { signal, query: { date } }),
  });

export const saveAttendance = (
  sectionId: string,
  date: string,
  records: { enrollmentId: string; status: AttendanceCode }[],
  reason?: string,
) =>
  api<unknown>(`/attendance/sections/${encodeURIComponent(sectionId)}`, {
    method: 'PUT',
    query: { date },
    body: { records, ...(reason ? { reason } : {}) },
  });

// --- Homework -------------------------------------------------------------------

export interface HomeworkItem {
  id: string;
  sectionId: string;
  sectionName: string;
  className: string;
  classSubjectId: string;
  subjectName: string;
  title: string;
  description: string | null;
  assignedOn: string;
  dueDate: string;
  attachments: number;
  submitted: number;
  students: number | null;
}

export interface HomeworkDetail extends HomeworkItem {
  attachmentLinks: { fileId: string; name: string; url: string }[];
  roster: {
    enrollmentId: string;
    rollNo: string | null;
    name: string;
    submitted: boolean;
    submission: {
      source: 'teacher' | 'online';
      late: boolean;
      note: string | null;
      files: { fileId: string; name: string; url: string | null }[];
      feedback: string | null;
      grade: string | null;
    } | null;
  }[];
}

export interface HomeworkOption {
  sectionId: string;
  sectionName: string;
  className: string;
  classSubjectId: string;
  subjectName: string;
}

export const homeworkListQuery = () =>
  queryOptions({
    queryKey: ['homework', 'list'],
    queryFn: ({ signal }) => api<HomeworkItem[]>('/homework', { signal }),
  });

export const homeworkOptionsQuery = () =>
  queryOptions({
    queryKey: ['homework', 'options'],
    queryFn: ({ signal }) => api<HomeworkOption[]>('/homework/options', { signal }),
  });

export const homeworkDetailQuery = (id: string) =>
  queryOptions({
    queryKey: ['homework', id],
    queryFn: ({ signal }) => api<HomeworkDetail>(`/homework/${encodeURIComponent(id)}`, { signal }),
  });

export const setHomework = (body: {
  sectionId: string;
  classSubjectId: string;
  title: string;
  description?: string;
  dueDate: string;
  attachmentFileIds?: string[];
}) => api<HomeworkDetail>('/homework', { method: 'POST', body });

export const saveSubmissions = (id: string, enrollmentIds: string[]) =>
  api<HomeworkDetail>(`/homework/${encodeURIComponent(id)}/submissions`, {
    method: 'PUT',
    body: { enrollmentIds },
  });

// --- Diary ------------------------------------------------------------------------

export type DiaryCategory = 'note' | 'reminder' | 'event' | 'behaviour' | 'achievement' | 'health' | 'other';
export const DIARY_CATEGORIES: DiaryCategory[] = [
  'note',
  'reminder',
  'event',
  'behaviour',
  'achievement',
  'health',
  'other',
];

export interface DiaryNote {
  id: string;
  sectionId: string;
  sectionName: string;
  className: string;
  studentIds: string[];
  category: DiaryCategory;
  title: string;
  body: string;
  entryDate: string;
  needsSignature: boolean;
  allowReply: boolean;
  authorName: string;
  files: number;
  seen: number;
  replies: number;
  audience: number | null;
}

export interface DiaryDetail extends DiaryNote {
  fileLinks: { fileId: string; name: string; url: string }[];
  roster: {
    studentId: string;
    rollNo: string | null;
    name: string;
    seenAt: string | null;
    signerName: string | null;
    reply: string | null;
  }[];
}

export const diaryListQuery = () =>
  queryOptions({
    queryKey: ['diary', 'list'],
    queryFn: ({ signal }) => api<DiaryNote[]>('/diary', { signal }),
  });

export const diaryNoteQuery = (id: string) =>
  queryOptions({
    queryKey: ['diary', id],
    queryFn: ({ signal }) => api<DiaryDetail>(`/diary/${encodeURIComponent(id)}`, { signal }),
  });

export const diarySectionsQuery = () =>
  queryOptions({
    queryKey: ['diary', 'sections'],
    queryFn: ({ signal }) =>
      api<{ sectionId: string; sectionName: string; className: string }[]>('/diary/sections', { signal }),
  });

export const diaryStudentsQuery = (sectionId: string) =>
  queryOptions({
    queryKey: ['diary', 'students', sectionId],
    queryFn: ({ signal }) =>
      api<{ studentId: string; rollNo: string | null; name: string }[]>(
        `/diary/sections/${encodeURIComponent(sectionId)}/students`,
        { signal },
      ),
  });

export const writeDiaryNote = (body: {
  sectionId: string;
  studentIds?: string[];
  category: DiaryCategory;
  title: string;
  body: string;
  needsSignature?: boolean;
  allowReply?: boolean;
}) => api<DiaryDetail>('/diary', { method: 'POST', body });

// --- Student leave --------------------------------------------------------------

export type LeaveStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface LeaveRequest {
  id: string;
  fromDate: string;
  toDate: string;
  reason: string;
  status: LeaveStatus;
  decisionNote: string | null;
  student: { id: string; fullName: string };
  enrollment: { rollNo: string | null; section: { name: string; schoolClass: { name: string } } };
}

export const leavesQuery = (status: LeaveStatus | 'all') =>
  queryOptions({
    queryKey: ['leaves', status],
    queryFn: ({ signal }) =>
      api<LeaveRequest[]>('/student-leaves', {
        signal,
        query: { status: status === 'all' ? undefined : status, limit: 100 },
      }),
  });

export const decideLeave = (id: string, decision: 'approve' | 'reject', note?: string) =>
  api<LeaveRequest>(`/student-leaves/${encodeURIComponent(id)}/${decision}`, {
    method: 'POST',
    body: note ? { note } : {},
  });

// --- Notices ----------------------------------------------------------------------

export type NoticeAudience = 'all' | 'staff' | 'guardians' | 'students';

export interface StaffNotice {
  id: string;
  title: string;
  body: string;
  audience: { type: string; ids: string[] };
  publishAt: string;
  pinned: boolean;
  read?: boolean;
}

export const noticeFeedQuery = () =>
  queryOptions({
    queryKey: ['notices', 'feed'],
    queryFn: ({ signal }) => api<StaffNotice[]>('/notices/feed', { signal, query: { limit: 50 } }),
  });

export const postNotice = (body: {
  title: string;
  body: string;
  audience: { type: NoticeAudience };
  pinned?: boolean;
}) => api<StaffNotice>('/notices', { method: 'POST', body });

/** Sort by roll number as a number (1, 2, … 10), then name. */
export function byRoll<R extends { rollNo: string | null; name: string }>(rows: R[]): R[] {
  const n = (r: R) => (r.rollNo && /^\d+$/.test(r.rollNo) ? Number(r.rollNo) : Number.MAX_SAFE_INTEGER);
  return [...rows].sort((a, b) => n(a) - n(b) || a.name.localeCompare(b.name));
}
