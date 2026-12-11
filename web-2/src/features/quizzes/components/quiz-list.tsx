"use client"

import { useQuery } from "@tanstack/react-query"
import { ClipboardCheckIcon, PlusIcon } from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"

import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { Skeleton } from "~/components/ui/skeleton"
import { Can } from "~/features/access/can"
import { useSchoolFormat } from "~/features/settings/use-school-format"

import { quizListQuery, type QuizSummary } from "../api"

/** Where a quiz stands right now, for its badge. */
export function quizPhase(
  q: Pick<QuizSummary, "status" | "opensAt" | "closesAt">
) {
  if (q.status === "draft") return "draft" as const
  const now = Date.now()
  if (now < new Date(q.opensAt).getTime()) return "scheduled" as const
  if (now > new Date(q.closesAt).getTime()) return "closed" as const
  return "open" as const
}

/** `/dashboard/quizzes`: quizzes and tests, newest first. */
export function QuizList() {
  const t = useTranslations("quizzes")
  const f = useSchoolFormat()
  const list = useQuery(quizListQuery())
  const rows = list.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <Can permission="homework:manage">
        <Button
          className="self-end"
          render={<Link href="/dashboard/quizzes/new" />}
          nativeButton={false}
        >
          <PlusIcon data-icon="inline-start" />
          {t("new")}
        </Button>
      </Can>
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
          {rows.map((q) => {
            const phase = quizPhase(q)
            return (
              <li key={q.id}>
                <Link
                  href={`/dashboard/quizzes/${q.id}`}
                  className="flex flex-wrap items-start gap-3 px-4 py-3 hover:bg-muted/50"
                >
                  <ClipboardCheckIcon className="mt-0.5 size-5 text-muted-foreground" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-medium">{q.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {t(`kinds.${q.kind}`)} · {q.subjectName} · {q.className} ·{" "}
                      {f.dateTime(q.opensAt)} – {f.dateTime(q.closesAt)}
                    </span>
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t("marksTotal", { n: q.totalMarks })}
                    {q.status === "published" &&
                      ` · ${t("attempted", { n: q.attempted ?? 0 })}`}
                  </span>
                  <Badge
                    variant={
                      phase === "open"
                        ? "default"
                        : phase === "draft"
                          ? "secondary"
                          : "outline"
                    }
                  >
                    {t(`phases.${phase}`)}
                  </Badge>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
