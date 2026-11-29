"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CheckCircle2Icon } from "lucide-react"
import { useTranslations } from "next-intl"

import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card"
import { toast } from "~/components/ui/toast"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"

import {
  childCollectionsQuery,
  childKeys,
  declineCollection,
  joinCollection,
  type PortalCollection,
} from "../api"

/**
 * Trips, events and activities for this child. Optional ones ask the
 * family to join (which bills the child: the bill then appears under Pay
 * online) or to say no.
 */
export function ChildEvents({ studentId }: { studentId: string }) {
  const t = useTranslations("portal.events")
  const list = useQuery(childCollectionsQuery(studentId))
  if (!list.data?.length) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("title")}</h2>
        </CardTitle>
        <CardDescription>{t("hint")}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y">
          {list.data.map((c) => (
            <EventRow key={c.id} studentId={studentId} event={c} />
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

function EventRow({
  studentId,
  event: c,
}: {
  studentId: string
  event: PortalCollection
}) {
  const t = useTranslations("portal.events")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const answer = useMutation({
    mutationFn: (join: boolean) =>
      join
        ? joinCollection(studentId, c.id)
        : declineCollection(studentId, c.id),
    onSuccess: async (_, join) => {
      toast.add({
        title: join ? t("joined") : t("declined"),
        description: join ? t("joinedHint") : undefined,
        type: "success",
      })
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: childCollectionsQuery(studentId).queryKey,
        }),
        queryClient.invalidateQueries({ queryKey: childKeys.fees(studentId) }),
      ])
    },
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })
  const canAnswer = c.mode === "optional" && c.status === "open"

  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-start gap-3">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-medium">{c.title}</span>
          <span className="text-xs text-muted-foreground">
            {f.money(c.amount)} · {t("payBy", { date: f.date(c.dueDate) })}
          </span>
          {c.description && (
            <span className="mt-1 text-sm text-muted-foreground">
              {c.description}
            </span>
          )}
        </span>
        <State event={c} />
      </div>
      {canAnswer && c.memberStatus !== "billed" && (
        <div className="flex gap-2">
          <Button
            size="sm"
            disabled={answer.isPending}
            onClick={() => answer.mutate(true)}
          >
            {t("join", { amount: f.money(c.amount) })}
          </Button>
          {c.memberStatus === "pending" && (
            <Button
              size="sm"
              variant="outline"
              disabled={answer.isPending}
              onClick={() => answer.mutate(false)}
            >
              {t("noThanks")}
            </Button>
          )}
        </div>
      )}
      {canAnswer && c.memberStatus === "billed" && !c.paid && (
        <Button
          size="sm"
          variant="ghost"
          className="self-start"
          disabled={answer.isPending}
          onClick={() => answer.mutate(false)}
        >
          {t("changedMind")}
        </Button>
      )}
    </li>
  )
}

function State({ event: c }: { event: PortalCollection }) {
  const t = useTranslations("portal.events")
  if (c.memberStatus === "pending")
    return <Badge variant="outline">{t("states.pending")}</Badge>
  if (c.memberStatus === "declined")
    return <Badge variant="secondary">{t("states.declined")}</Badge>
  if (c.paid)
    return (
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        <CheckCircle2Icon className="size-3" />
        {t("states.paid")}
      </span>
    )
  return <Badge variant="destructive">{t("states.unpaid")}</Badge>
}
