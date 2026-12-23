"use client"

import { useQuery } from "@tanstack/react-query"
import { PlusIcon, TrophyIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useState } from "react"

import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Skeleton } from "~/components/ui/skeleton"
import { Can } from "~/features/access/can"
import { useSchoolFormat } from "~/features/settings/use-school-format"

import { OLYMPIAD_STATUSES, olympiadsQuery, type OlympiadStatus } from "../api"

export function StatusBadge({ status }: { status: OlympiadStatus }) {
  const t = useTranslations("olympiads.statuses")
  const variant =
    status === "open"
      ? "default"
      : status === "cancelled"
        ? "destructive"
        : status === "draft"
          ? "outline"
          : "secondary"
  return <Badge variant={variant}>{t(status)}</Badge>
}

/** `/dashboard/olympiads`: olympiads and competitive exams. */
export function OlympiadList() {
  const t = useTranslations("olympiads")
  const f = useSchoolFormat()
  const [status, setStatus] = useState("")
  const list = useQuery(olympiadsQuery(status))
  const rows = list.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          aria-label={t("status")}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <NativeSelectOption value="">{t("allStatuses")}</NativeSelectOption>
          {OLYMPIAD_STATUSES.map((s) => (
            <NativeSelectOption key={s} value={s}>
              {t(`statuses.${s}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Can permission="homework:manage">
          <Button
            className="ms-auto"
            render={<Link href="/dashboard/olympiads/new" />}
            nativeButton={false}
          >
            <PlusIcon data-icon="inline-start" />
            {t("add")}
          </Button>
        </Can>
      </div>
      {list.isPending ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : rows.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyTitle>{t("empty")}</EmptyTitle>
            <EmptyDescription>{t("emptyBody")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="flex flex-col divide-y rounded-xl border bg-card">
          {rows.map((o) => (
            <li key={o.id}>
              <Link
                href={`/dashboard/olympiads/${o.id}`}
                className="flex flex-wrap items-start gap-3 px-4 py-3 hover:bg-muted/50"
              >
                <TrophyIcon className="mt-0.5 size-5 text-muted-foreground" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium">{o.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {o.organiser}
                    {o.subject && ` · ${o.subject}`}
                    {" · "}
                    {t("examOn", { date: f.date(o.examDate) })}
                    {" · "}
                    {t("registerBy", { date: f.date(o.registrationDeadline) })}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1 text-sm">
                  <span>{o.fee > 0 ? f.money(o.fee) : t("free")}</span>
                  {o.status !== "draft" && (
                    <span className="text-xs text-muted-foreground">
                      {t("registeredCount", { n: o.registered })}
                      {o.fee > 0 && ` · ${t("paidCount", { n: o.paid })}`}
                    </span>
                  )}
                </span>
                <StatusBadge status={o.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
