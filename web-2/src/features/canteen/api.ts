import { queryOptions } from "@tanstack/react-query"

import { apiFetch, apiFetchPage } from "~/lib/api/client"

// Canteen wallets (backend/src/modules/canteen/): the counter charges a
// student's wallet; the office runs the menu, top-ups and refunds.

export type WalletStatus = "active" | "frozen"
export type WalletTxKind = "topup" | "purchase" | "reversal" | "refund"

export interface WalletView {
  studentId: string
  studentName: string
  admissionNumber: string
  className: string | null
  sectionName: string | null
  balance: number
  dailyLimit: number | null
  spentToday: number
  canSpend: number
  status: WalletStatus
  low: boolean
}

export interface WalletTx {
  id: string
  kind: WalletTxKind
  amount: number
  balanceAfter: number
  description: string
  channel: string | null
  createdAt: string
  businessDate: string
  reversed: boolean
}

export interface WalletStatement {
  wallet: WalletView
  transactions: WalletTx[]
}

export interface CanteenItem {
  id: string
  name: string
  price: number
  isActive: boolean
  sortOrder: number
}

export interface CanteenDay {
  date: string
  sales: number
  saleCount: number
  topups: number
  topupCount: number
  refunds: number
}

export const canteenKeys = {
  all: ["canteen"] as const,
  menu: (all: boolean) => ["canteen", "menu", all] as const,
  wallet: (studentId: string) => ["canteen", "wallet", studentId] as const,
  wallets: (q: string, low: boolean, page: number) =>
    ["canteen", "wallets", q, low, page] as const,
  today: ["canteen", "today"] as const,
}

export const menuQuery = (all = false) =>
  queryOptions({
    queryKey: canteenKeys.menu(all),
    queryFn: ({ signal }) =>
      apiFetch<CanteenItem[]>("/canteen/menu", {
        signal,
        query: { all: all ? "true" : undefined },
      }),
  })

export const walletQuery = (studentId: string) =>
  queryOptions({
    queryKey: canteenKeys.wallet(studentId),
    queryFn: ({ signal }) =>
      apiFetch<WalletStatement>(`/canteen/wallets/${studentId}`, { signal }),
  })

export const walletsQuery = (q: string, low: boolean, page: number) =>
  queryOptions({
    queryKey: canteenKeys.wallets(q, low, page),
    queryFn: ({ signal }) =>
      apiFetchPage<WalletView>("/canteen/wallets", {
        signal,
        query: { q: q || undefined, low: low ? "true" : undefined, page },
      }),
  })

export const canteenTodayQuery = () =>
  queryOptions({
    queryKey: canteenKeys.today,
    queryFn: ({ signal }) => apiFetch<CanteenDay>("/canteen/today", { signal }),
  })

/** An admission number typed or scanned from the ID card. */
export const lookupWallet = (code: string) =>
  apiFetch<WalletView>("/canteen/lookup", { query: { code } })

export interface SaleLine {
  itemId?: string
  name?: string
  price?: number
  quantity: number
}

export const sell = (
  body: { studentId: string; lines: SaleLine[] },
  idempotencyKey: string
) =>
  apiFetch<{ transactionId: string; total: number; wallet: WalletView }>(
    "/canteen/sales",
    { method: "POST", body, headers: { "idempotency-key": idempotencyKey } }
  )

export const reverseSale = (id: string) =>
  apiFetch<WalletView>(`/canteen/sales/${id}/reverse`, { method: "POST" })

export const topupAtOffice = (
  body: {
    studentId: string
    amount: number
    channel: "cash" | "upi"
    reference?: string
  },
  idempotencyKey: string
) =>
  apiFetch<WalletView>("/canteen/topups", {
    method: "POST",
    body,
    headers: { "idempotency-key": idempotencyKey },
  })

export const refundWallet = (
  body: { studentId: string; amount: number; reason: string },
  idempotencyKey: string
) =>
  apiFetch<WalletView>("/canteen/refunds", {
    method: "POST",
    body,
    headers: { "idempotency-key": idempotencyKey },
  })

export const setWalletRules = (
  studentId: string,
  body: { dailyLimit?: number | null; status?: WalletStatus }
) =>
  apiFetch<WalletView>(`/canteen/wallets/${studentId}`, {
    method: "PATCH",
    body,
  })

export const addMenuItem = (body: { name: string; price: number }) =>
  apiFetch<CanteenItem>("/canteen/menu", { method: "POST", body })

export const updateMenuItem = (
  id: string,
  body: Partial<Pick<CanteenItem, "name" | "price" | "isActive">>
) => apiFetch<CanteenItem>(`/canteen/menu/${id}`, { method: "PATCH", body })

export const removeMenuItem = (id: string) =>
  apiFetch<void>(`/canteen/menu/${id}`, { method: "DELETE" })
