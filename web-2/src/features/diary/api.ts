import { queryOptions } from "@tanstack/react-query"

import { apiFetch } from "~/lib/api/client"

export type DiaryCategory =
  | "note"
  | "reminder"
  | "event"
  | "behaviour"
  | "achievement"
  | "health"
  | "other"

export const DIARY_CATEGORIES: DiaryCategory[] = [
  "note",
  "reminder",
  "event",
  "behaviour",
  "achievement",
  "health",
  "other",
]

export interface DiaryNote {
  id: string
  sectionId: string
  sectionName: string
  className: string
  studentIds: string[]
  category: DiaryCategory
  title: string
  body: string
  entryDate: string
  needsSignature: boolean
  allowReply: boolean
  authorName: string
  files: number
  seen: number
  replies: number
  /** Students it's for; null on lists of whole-section notes. */
  audience: number | null
  createdAt: string
}

export interface DiaryDetail extends DiaryNote {
  fileLinks: { fileId: string; name: string; url: string }[]
  roster: {
    studentId: string
    rollNo: string | null
    name: string
    seenAt: string | null
    signerName: string | null
    reply: string | null
    repliedAt: string | null
  }[]
}

export const diaryKeys = {
  all: ["diary"] as const,
  list: (sectionId: string, category: string) =>
    ["diary", "list", sectionId, category] as const,
  one: (id: string) => ["diary", id] as const,
  sections: ["diary", "sections"] as const,
  students: (sectionId: string) => ["diary", "students", sectionId] as const,
}

export const diaryListQuery = (sectionId: string, category: string) =>
  queryOptions({
    queryKey: diaryKeys.list(sectionId, category),
    queryFn: ({ signal }) =>
      apiFetch<DiaryNote[]>("/diary", {
        signal,
        query: {
          sectionId: sectionId || undefined,
          category: category || undefined,
        },
      }),
  })

export const diaryNoteQuery = (id: string) =>
  queryOptions({
    queryKey: diaryKeys.one(id),
    queryFn: ({ signal }) => apiFetch<DiaryDetail>(`/diary/${id}`, { signal }),
  })

export const diarySectionsQuery = () =>
  queryOptions({
    queryKey: diaryKeys.sections,
    queryFn: ({ signal }) =>
      apiFetch<{ sectionId: string; sectionName: string; className: string }[]>(
        "/diary/sections",
        { signal }
      ),
  })

export const diaryStudentsQuery = (sectionId: string) =>
  queryOptions({
    queryKey: diaryKeys.students(sectionId),
    queryFn: ({ signal }) =>
      apiFetch<{ studentId: string; rollNo: string | null; name: string }[]>(
        `/diary/sections/${sectionId}/students`,
        { signal }
      ),
  })

export const uploadDiaryFile = (file: File) => {
  const form = new FormData()
  form.append("file", file)
  return apiFetch<{ fileId: string }>("/diary/files", {
    method: "POST",
    body: form,
  })
}

export const writeDiaryNote = (body: {
  sectionId: string
  studentIds?: string[]
  category: DiaryCategory
  title: string
  body: string
  entryDate?: string
  fileIds?: string[]
  needsSignature?: boolean
  allowReply?: boolean
}) => apiFetch<DiaryDetail>("/diary", { method: "POST", body })

export const deleteDiaryNote = (id: string) =>
  apiFetch<void>(`/diary/${id}`, { method: "DELETE" })
