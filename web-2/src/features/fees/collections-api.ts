import { queryOptions } from "@tanstack/react-query"

import { apiFetch, apiFetchPage } from "~/lib/api/client"

// Events, trips and activities (backend/src/modules/collections/): money
// beyond the regular fee, billed as ordinary invoices.

export type CollectionMode = "required" | "optional"
export type CollectionStatus = "draft" | "open" | "closed" | "cancelled"
export type CollectionMemberStatus = "pending" | "billed" | "declined"

export interface Collection {
  id: string
  title: string
  description: string | null
  amount: number
  dueDate: string
  mode: CollectionMode
  status: CollectionStatus
  sectionIds: string[]
  openedAt: string | null
  createdAt: string
}

export interface CollectionRow extends Collection {
  counts: { pending: number; billed: number; declined: number; paid: number }
}

export interface CollectionMember {
  id: string
  studentId: string
  studentName: string
  admissionNumber: string
  className: string | null
  sectionName: string | null
  status: CollectionMemberStatus
  invoiceId: string | null
  billed: number
  outstanding: number
  paid: boolean
  respondedAt: string | null
}

export interface CollectionDetail extends Collection {
  totals: {
    members: number
    billed: number
    paid: number
    pending: number
    declined: number
    expected: number
    collected: number
    outstanding: number
  }
  members: CollectionMember[]
}

export interface NewCollection {
  title: string
  description?: string
  amount: number
  dueDate: string
  mode: CollectionMode
  sectionIds: string[]
}

export const collectionKeys = {
  all: ["collections"] as const,
  list: (page: number) => ["collections", "list", page] as const,
  one: (id: string) => ["collections", id] as const,
}

export const collectionsQuery = (page: number) =>
  queryOptions({
    queryKey: collectionKeys.list(page),
    queryFn: ({ signal }) =>
      apiFetchPage<CollectionRow>("/collections", {
        signal,
        query: { page, limit: 20 },
      }),
  })

export const collectionQuery = (id: string) =>
  queryOptions({
    queryKey: collectionKeys.one(id),
    queryFn: ({ signal }) =>
      apiFetch<CollectionDetail>(`/collections/${id}`, { signal }),
  })

export const createCollection = (body: NewCollection) =>
  apiFetch<Collection>("/collections", { method: "POST", body })

export const updateCollection = (id: string, body: Partial<NewCollection>) =>
  apiFetch<Collection>(`/collections/${id}`, { method: "PATCH", body })

export const deleteCollection = (id: string) =>
  apiFetch<void>(`/collections/${id}`, { method: "DELETE" })

export const openCollection = (id: string) =>
  apiFetch<CollectionDetail>(`/collections/${id}/open`, { method: "POST" })

export const closeCollection = (id: string) =>
  apiFetch<CollectionDetail>(`/collections/${id}/close`, { method: "POST" })

export const cancelCollection = (id: string, reason: string) =>
  apiFetch<CollectionDetail>(`/collections/${id}/cancel`, {
    method: "POST",
    body: { reason },
  })

export const billCollectionStudents = (id: string, studentIds: string[]) =>
  apiFetch<CollectionDetail>(`/collections/${id}/members`, {
    method: "POST",
    body: { studentIds },
  })

export const remindCollection = (id: string) =>
  apiFetch<{ sent: number }>(`/collections/${id}/remind`, { method: "POST" })
