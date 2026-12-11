"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  CheckCircle2Icon,
  CreditCardIcon,
  DownloadIcon,
  ExternalLinkIcon,
  TrophyIcon,
} from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useState } from "react"

import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Card, CardContent } from "~/components/ui/card"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { randomId } from "~/lib/random-id"
import { cn } from "~/lib/utils"

import {
  childKeys,
  childOlympiadsQuery,
  createPaymentOrder,
  olympiadRegistration,
  paymentOptionsQuery,
  portalReceiptUrl,
  type PortalChild,
  type PortalOlympiad,
} from "../api"
import { withChild } from "../portal-nav"
import { ChildGate, PageFailed } from "./child-gate"
import { useCheckout } from "./use-checkout"

/** `/student/olympiads`: olympiads to register for, and paying the fee. */
export function ChildOlympiads() {
  const t = useTranslations("portal.olympiads")
  return (
    <ChildGate title={(name) => t("title", { name })}>
      {(child) => <OlympiadsBody key={child.studentId} child={child} />}
    </ChildGate>
  )
}

/** On the homework page: a link when there's anything to see. */
export function OlympiadsTeaser({ studentId }: { studentId: string }) {
  const t = useTranslations("portal.olympiads")
  const list = useQuery(childOlympiadsQuery(studentId))
  if (!list.data?.length) return null
  const open = list.data.filter(
    (o) => o.canRegister && o.registration?.status !== "registered"
  ).length
  const unpaid = list.data.filter(
    (o) => o.registration?.status === "registered" && !o.registration.paid
  ).length
  return (
    <Link
      href={withChild("/student/olympiads", studentId)}
      className="flex items-center gap-3 rounded-xl border bg-card px-4 py-3 hover:bg-muted/50"
    >
      <TrophyIcon className="size-5 text-primary" />
      <span className="flex flex-1 flex-col">
        <span className="text-sm font-medium">{t("teaser")}</span>
        <span className="text-xs text-muted-foreground">
          {unpaid > 0
            ? t("unpaidCount", { n: unpaid })
            : open > 0
              ? t("openCount", { n: open })
              : t("seeAll")}
        </span>
      </span>
    </Link>
  )
}

function OlympiadsBody({ child }: { child: PortalChild }) {
  const t = useTranslations("portal.olympiads")
  const list = useQuery(childOlympiadsQuery(child.studentId))
  if (list.isPending) return <Skeleton className="h-64 rounded-xl" />
  if (list.isError) return <PageFailed retry={list.refetch} />
  if (!list.data.length)
    return <p className="text-sm text-muted-foreground">{t("none")}</p>
  return (
    <ul className="flex flex-col gap-3">
      {list.data.map((o) => (
        <li key={o.id}>
          <OlympiadCard studentId={child.studentId} olympiad={o} />
        </li>
      ))}
    </ul>
  )
}

function OlympiadCard({
  studentId,
  olympiad: o,
}: {
  studentId: string
  olympiad: PortalOlympiad
}) {
  const t = useTranslations("portal.olympiads")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const r = o.registration
  const registered = r?.status === "registered"

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: childOlympiadsQuery(studentId).queryKey,
      }),
      queryClient.invalidateQueries({ queryKey: childKeys.fees(studentId) }),
    ])

  const change = useMutation({
    mutationFn: (action: "register" | "withdraw") =>
      olympiadRegistration(studentId, o.id, action),
    onSuccess: async (_, action) => {
      toast.add({
        title: action === "register" ? t("registered") : t("withdrawn"),
        description:
          action === "register" && o.fee > 0 ? t("registeredHint") : undefined,
        type: "success",
      })
      await refresh()
    },
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })

  return (
    <Card
      size="sm"
      className={cn(registered && !r.paid && "border-primary/60")}
    >
      <CardContent className="flex flex-col gap-2">
        <div className="flex items-start gap-2">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-xs font-medium text-primary">
              {o.organiser}
              {o.subject && ` · ${o.subject}`}
            </span>
            <span className="font-medium">{o.title}</span>
          </span>
          <State olympiad={o} />
        </div>
        <dl className="grid grid-cols-3 gap-2 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">{t("exam")}</dt>
            <dd>{f.date(o.examDate)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{t("registerBy")}</dt>
            <dd>{f.date(o.registrationDeadline)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">{t("fee")}</dt>
            <dd>{o.fee > 0 ? f.money(o.fee) : t("free")}</dd>
          </div>
        </dl>
        {o.description && (
          <p className="text-sm whitespace-pre-line">{o.description}</p>
        )}
        {(o.files.length > 0 || o.website) && (
          <div className="flex flex-wrap gap-3 text-sm">
            {o.files.map((file) => (
              <a
                key={file.fileId}
                href={file.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              >
                <DownloadIcon className="size-3.5" />
                {file.name}
              </a>
            ))}
            {o.website && (
              <a
                href={o.website}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              >
                <ExternalLinkIcon className="size-3.5" />
                {t("website")}
              </a>
            )}
          </div>
        )}
        {registered && r.receiptId && r.receiptNumber && r.paidAt && (
          <ReceiptLine
            receiptId={r.receiptId}
            number={r.receiptNumber}
            paidAt={r.paidAt}
          />
        )}
        <div className="flex flex-wrap items-center gap-2">
          {o.canRegister && !registered && (
            <Button
              size="sm"
              disabled={change.isPending}
              onClick={() => change.mutate("register")}
            >
              {o.fee > 0
                ? t("registerFor", { amount: f.money(o.fee) })
                : t("register")}
            </Button>
          )}
          {registered && r.invoiceId && r.outstanding > 0 && (
            <PayFee
              studentId={studentId}
              invoiceId={r.invoiceId}
              amount={r.outstanding}
              onPaid={refresh}
            />
          )}
          {registered && r.canWithdraw && (
            <Button
              size="sm"
              variant="ghost"
              disabled={change.isPending}
              onClick={() => {
                if (window.confirm(t("withdrawConfirm")))
                  change.mutate("withdraw")
              }}
            >
              {t("withdraw")}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

/** "Paid on … · Receipt RCP-…" with the receipt PDF. */
function ReceiptLine({
  receiptId,
  number,
  paidAt,
}: {
  receiptId: string
  number: string
  paidAt: string
}) {
  const t = useTranslations("portal.olympiads")
  const f = useSchoolFormat()
  const download = useMutation({
    mutationFn: () => portalReceiptUrl(receiptId),
    onSuccess: (url) => window.open(url, "_blank", "noopener"),
    onError: () => toast.add({ title: t("receiptFailed"), type: "error" }),
  })
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted px-3 py-2 text-sm">
      <CheckCircle2Icon className="size-4 text-primary" />
      <span className="flex-1">
        {t("paidOn", { date: f.date(paidAt) })}
        {" · "}
        <span className="font-mono text-xs">{number}</span>
      </span>
      <Button
        size="sm"
        variant="outline"
        disabled={download.isPending}
        onClick={() => download.mutate()}
      >
        <DownloadIcon data-icon="inline-start" />
        {download.isPending ? t("preparing") : t("receipt")}
      </Button>
    </div>
  )
}

function State({ olympiad: o }: { olympiad: PortalOlympiad }) {
  const t = useTranslations("portal.olympiads")
  const r = o.registration
  if (r?.status === "registered") {
    if (r.paid)
      return (
        <Badge variant="secondary">
          <CheckCircle2Icon data-icon="inline-start" />
          {t("states.registered")}
        </Badge>
      )
    return <Badge variant="destructive">{t("states.feeDue")}</Badge>
  }
  if (o.status === "cancelled")
    return <Badge variant="outline">{t("states.cancelled")}</Badge>
  if (!o.canRegister)
    return <Badge variant="outline">{t("states.closed")}</Badge>
  return null
}

/** Pays this one bill through the school's gateway. */
function PayFee({
  studentId,
  invoiceId,
  amount,
  onPaid,
}: {
  studentId: string
  invoiceId: string
  amount: number
  onPaid: () => Promise<unknown>
}) {
  const t = useTranslations("portal.olympiads")
  const tp = useTranslations("portal.pay")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const options = useQuery(paymentOptionsQuery())
  // One key per attempt: a retry after a network error is the same order.
  const [attempt, setAttempt] = useState(() => randomId())
  const checkout = useCheckout(async (done) => {
    await Promise.all([
      onPaid(),
      queryClient.invalidateQueries({ queryKey: childKeys.payments }),
    ])
    toast.add(
      done.status === "paid"
        ? {
            title: tp("paid", { amount: f.money(done.amount) }),
            description: tp("paidHint"),
            type: "success",
          }
        : {
            title: tp("failed"),
            description: done.failureReason ?? undefined,
            type: "error",
          }
    )
  })
  const pay = useMutation({
    mutationFn: async () => {
      const order = await createPaymentOrder(
        { studentIds: [studentId], invoiceIds: [invoiceId] },
        attempt
      )
      setAttempt(randomId())
      await checkout.open(order)
    },
    onError: (error) =>
      toast.add({
        title: tp("startFailed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })
  if (!options.data?.enabled)
    return <p className="text-xs text-muted-foreground">{t("payAtSchool")}</p>
  return (
    <>
      <Button size="sm" disabled={pay.isPending} onClick={() => pay.mutate()}>
        <CreditCardIcon data-icon="inline-start" />
        {t("pay", { amount: f.money(amount) })}
      </Button>
      {checkout.dialog}
    </>
  )
}
