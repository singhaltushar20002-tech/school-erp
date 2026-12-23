"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CheckCheckIcon, DownloadIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"

import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Card, CardContent } from "~/components/ui/card"
import { Skeleton } from "~/components/ui/skeleton"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { cn } from "~/lib/utils"

import {
  childDiaryQuery,
  signDiaryNote,
  type PortalChild,
  type PortalDiaryNote,
} from "../api"
import { ChildGate, PageFailed } from "./child-gate"

/** `/student/diary`: notes from the teachers, to read and sign. */
export function ChildDiary() {
  const t = useTranslations("portal.diary")
  return (
    <ChildGate title={(name) => t("title", { name })}>
      {(child) => <DiaryBody key={child.studentId} child={child} />}
    </ChildGate>
  )
}

function DiaryBody({ child }: { child: PortalChild }) {
  const t = useTranslations("portal.diary")
  const list = useQuery(childDiaryQuery(child.studentId))
  if (list.isPending) return <Skeleton className="h-64 rounded-xl" />
  if (list.isError) return <PageFailed retry={list.refetch} />
  if (!list.data.length)
    return <p className="text-sm text-muted-foreground">{t("none")}</p>
  const toSign = list.data.filter((d) => d.needsSignature && !d.seenAt).length
  return (
    <div className="flex flex-col gap-3">
      {toSign > 0 && (
        <p className="text-sm font-medium text-primary">
          {t("toSign", { n: toSign })}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {list.data.map((d) => (
          <li key={d.id}>
            <NoteCard studentId={child.studentId} note={d} />
          </li>
        ))}
      </ul>
    </div>
  )
}

function NoteCard({
  studentId,
  note: d,
}: {
  studentId: string
  note: PortalDiaryNote
}) {
  const t = useTranslations("portal.diary")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const [reply, setReply] = useState("")
  const sign = useMutation({
    mutationFn: (text?: string) => signDiaryNote(studentId, d.id, text),
    onSuccess: async (_, text) => {
      toast.add({ title: text ? t("replied") : t("signed"), type: "success" })
      setReply("")
      await queryClient.invalidateQueries({
        queryKey: childDiaryQuery(studentId).queryKey,
      })
    },
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })
  const waiting = d.needsSignature && !d.seenAt

  return (
    <Card size="sm" className={cn(waiting && "border-primary/60")}>
      <CardContent className="flex flex-col gap-2">
        <div className="flex items-start gap-2">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-xs font-medium text-primary">
              {t(`categories.${d.category}`)} · {f.date(d.entryDate)}
            </span>
            <span className="font-medium">{d.title}</span>
            {d.authorName && (
              <span className="text-xs text-muted-foreground">
                {t("from", { name: d.authorName })}
              </span>
            )}
          </span>
          {d.seenAt && (
            <Badge variant="secondary">
              <CheckCheckIcon data-icon="inline-start" />
              {t("seen")}
            </Badge>
          )}
        </div>
        <p className="text-sm whitespace-pre-line">{d.body}</p>
        {d.files.length > 0 && (
          <div className="flex flex-wrap gap-3 text-sm">
            {d.files.map((file) => (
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
          </div>
        )}
        {d.seenAt && (
          <p className="text-xs text-muted-foreground">
            {t("signedBy", {
              name: d.signerName ?? "",
              when: f.dateTime(d.seenAt),
            })}
          </p>
        )}
        {d.reply && (
          <div className="rounded-lg bg-muted px-3 py-2 text-sm">
            <span className="text-xs text-muted-foreground">
              {t("yourReply")}
            </span>
            <p className="whitespace-pre-line">{d.reply}</p>
          </div>
        )}
        {d.allowReply && !d.reply && (
          <div className="flex flex-col gap-2">
            <Textarea
              aria-label={t("replyLabel")}
              placeholder={t("replyPlaceholder")}
              rows={2}
              maxLength={2000}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
            />
          </div>
        )}
        {(waiting || (d.allowReply && !d.reply && reply.trim())) && (
          <Button
            size="sm"
            className="self-start"
            disabled={sign.isPending}
            onClick={() => sign.mutate(reply.trim() || undefined)}
          >
            {reply.trim()
              ? waiting
                ? t("signAndReply")
                : t("sendReply")
              : t("sign")}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
