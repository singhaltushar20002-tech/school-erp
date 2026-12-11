import { queryOptions } from "@tanstack/react-query"

import { apiFetch } from "~/lib/api/client"

/** File types teachers share and students hand in (the backend checks too). */
export const LEARNING_ACCEPT =
  ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp"

export interface FileLink {
  fileId: string
  name: string
  url: string | null
}

/** A student's hand-in: ticked by the teacher or handed in online. */
export interface Submission {
  source: "teacher" | "online"
  handedInAt: string
  late: boolean
  note: string | null
  files: FileLink[]
  feedback: string | null
  grade: string | null
  checkedAt: string | null
}

export interface HomeworkItem {
  id: string
  sectionId: string
  sectionName: string
  classId: string | null
  className: string
  classSubjectId: string
  subjectName: string
  title: string
  description: string | null
  assignedOn: string
  dueDate: string
  attachments: number
  submitted: number
  students: number | null
}

export interface HomeworkDetail extends HomeworkItem {
  attachmentLinks: { fileId: string; name: string; url: string }[]
  roster: {
    enrollmentId: string
    rollNo: string | null
    name: string
    submitted: boolean
    submission: Submission | null
  }[]
}

export interface HomeworkOption {
  sectionId: string
  sectionName: string
  className: string
  classSubjectId: string
  subjectName: string
}

export const homeworkKeys = {
  all: ["homework"] as const,
  list: ["homework", "list"] as const,
  options: ["homework", "options"] as const,
  detail: (id: string) => ["homework", id] as const,
}

export const homeworkListQuery = () =>
  queryOptions({
    queryKey: homeworkKeys.list,
    queryFn: ({ signal }) => apiFetch<HomeworkItem[]>("/homework", { signal }),
  })

export const homeworkOptionsQuery = () =>
  queryOptions({
    queryKey: homeworkKeys.options,
    queryFn: ({ signal }) =>
      apiFetch<HomeworkOption[]>("/homework/options", { signal }),
  })

export const homeworkQuery = (id: string) =>
  queryOptions({
    queryKey: homeworkKeys.detail(id),
    queryFn: ({ signal }) =>
      apiFetch<HomeworkDetail>(`/homework/${id}`, { signal }),
  })

export const uploadHomeworkFile = async (file: File) => {
  const form = new FormData()
  form.append("file", file)
  return apiFetch<{ fileId: string }>("/homework/attachments", {
    method: "POST",
    body: form,
  })
}

export const setHomework = (body: {
  sectionId: string
  classSubjectId: string
  title: string
  description?: string | null
  dueDate: string
  attachmentFileIds?: string[]
}) => apiFetch<HomeworkDetail>("/homework", { method: "POST", body })

export const saveSubmissions = (id: string, enrollmentIds: string[]) =>
  apiFetch<HomeworkDetail>(`/homework/${id}/submissions`, {
    method: "PUT",
    body: { enrollmentIds },
  })

export const deleteHomework = (id: string) =>
  apiFetch<void>(`/homework/${id}`, { method: "DELETE" })

/** Comments and a grade on one student's hand-in; the family is told. */
export const reviewSubmission = (
  id: string,
  enrollmentId: string,
  body: { feedback?: string; grade?: string }
) =>
  apiFetch<HomeworkDetail>(
    `/homework/${id}/submissions/${enrollmentId}/review`,
    { method: "PUT", body }
  )

// --- Study material ------------------------------------------------------

export type MaterialKind =
  "worksheet" | "assignment" | "test_paper" | "notes" | "syllabus" | "other"

export const MATERIAL_KINDS: MaterialKind[] = [
  "worksheet",
  "assignment",
  "test_paper",
  "notes",
  "syllabus",
  "other",
]

export interface StudyMaterial {
  id: string
  sectionId: string
  sectionName: string
  className: string
  classSubjectId: string
  subjectName: string
  kind: MaterialKind
  title: string
  description: string | null
  files: FileLink[]
  createdAt: string
}

export const materialKeys = {
  all: ["study-materials"] as const,
  list: (kind: string) => ["study-materials", "list", kind] as const,
  one: (id: string) => ["study-materials", id] as const,
}

export const studyMaterialsQuery = (kind: string) =>
  queryOptions({
    queryKey: materialKeys.list(kind),
    queryFn: ({ signal }) =>
      apiFetch<StudyMaterial[]>("/study-materials", {
        signal,
        query: { kind: kind || undefined },
      }),
  })

export const studyMaterialQuery = (id: string) =>
  queryOptions({
    queryKey: materialKeys.one(id),
    queryFn: ({ signal }) =>
      apiFetch<StudyMaterial>(`/study-materials/${id}`, { signal }),
  })

export const uploadMaterialFile = async (file: File) => {
  const form = new FormData()
  form.append("file", file)
  return apiFetch<{ fileId: string }>("/study-materials/files", {
    method: "POST",
    body: form,
  })
}

export const shareMaterial = (body: {
  sectionIds: string[]
  classSubjectId: string
  kind: MaterialKind
  title: string
  description?: string
  fileIds: string[]
}) => apiFetch<StudyMaterial[]>("/study-materials", { method: "POST", body })

export const deleteMaterial = (id: string) =>
  apiFetch<void>(`/study-materials/${id}`, { method: "DELETE" })
