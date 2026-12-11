import { queryOptions } from "@tanstack/react-query"

import { apiFetch } from "~/lib/api/client"

export type OlympiadStatus = "draft" | "open" | "closed" | "cancelled"

export const OLYMPIAD_STATUSES: OlympiadStatus[] = [
  "draft",
  "open",
  "closed",
  "cancelled",
]

export interface Olympiad {
  id: string
  title: string
  organiser: string
  subject: string
  description: string
  website: string | null
  examDate: string
  registrationDeadline: string
  /** Per student, minor units; 0 = free. */
  fee: number
  sectionIds: string[]
  status: OlympiadStatus
  files: number
  publishedAt: string | null
  createdAt: string
}

export interface OlympiadSummary extends Olympiad {
  registered: number
  paid: number
}

export interface OlympiadDetail extends Olympiad {
  sections: { sectionId: string; className: string; sectionName: string }[]
  fileLinks: { fileId: string; name: string; url: string }[]
  totals: {
    registered: number
    paid: number
    expected: number
    collected: number
  }
  roster: {
    id: string
    studentId: string
    name: string
    admissionNumber: string
    className: string
    sectionName: string
    status: "registered" | "withdrawn"
    registeredAt: string
    withdrawnAt: string | null
    billed: number
    outstanding: number
    paid: boolean
    paidAt: string | null
    receiptNumber: string | null
  }[]
}

export interface OlympiadInput {
  title: string
  organiser: string
  subject: string
  description: string
  website?: string
  examDate: string
  registrationDeadline: string
  fee: number
  sectionIds: string[]
  fileIds: string[]
}

export const olympiadKeys = {
  all: ["olympiads"] as const,
  list: (status: string) => ["olympiads", "list", status] as const,
  one: (id: string) => ["olympiads", id] as const,
  sections: ["olympiads", "sections"] as const,
}

export const olympiadsQuery = (status: string) =>
  queryOptions({
    queryKey: olympiadKeys.list(status),
    queryFn: ({ signal }) =>
      apiFetch<OlympiadSummary[]>("/olympiads", {
        signal,
        query: { status: status || undefined },
      }),
  })

export const olympiadQuery = (id: string) =>
  queryOptions({
    queryKey: olympiadKeys.one(id),
    queryFn: ({ signal }) =>
      apiFetch<OlympiadDetail>(`/olympiads/${id}`, { signal }),
  })

export const olympiadSectionsQuery = () =>
  queryOptions({
    queryKey: olympiadKeys.sections,
    queryFn: ({ signal }) =>
      apiFetch<{
        sections: {
          sectionId: string
          sectionName: string
          className: string
        }[]
        /** Whether the caller may publish one with a fee. */
        canBill: boolean
      }>("/olympiads/sections", { signal }),
  })

export const uploadOlympiadFile = (file: File) => {
  const form = new FormData()
  form.append("file", file)
  return apiFetch<{ fileId: string }>("/olympiads/files", {
    method: "POST",
    body: form,
  })
}

export const saveOlympiad = (id: string | null, body: OlympiadInput) =>
  apiFetch<OlympiadDetail>(id ? `/olympiads/${id}` : "/olympiads", {
    method: id ? "PATCH" : "POST",
    body,
  })

export const olympiadAction = (
  id: string,
  action: "publish" | "close" | "cancel",
  reason?: string
) =>
  apiFetch<OlympiadDetail>(`/olympiads/${id}/${action}`, {
    method: "POST",
    body: action === "cancel" ? { reason } : {},
  })

export const deleteOlympiad = (id: string) =>
  apiFetch<void>(`/olympiads/${id}`, { method: "DELETE" })

/** The registrations workbook as the BFF serves it. */
export const registrationsSheetUrl = (id: string) =>
  `/api/olympiads/${id}/registrations.xlsx`
