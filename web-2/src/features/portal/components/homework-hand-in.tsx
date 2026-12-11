"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  DownloadIcon,
  FileTextIcon,
  PaperclipIcon,
  SendIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useRef, useState } from "react"

import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card"
import { Label } from "~/components/ui/label"
import { Skeleton } from "~/components/ui/skeleton"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { LEARNING_ACCEPT } from "~/features/homework/api"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"

import {
  childHomeworkQuery,
  childStudyMaterialsQuery,
  handInHomework,
  uploadHomeworkWork,
  type PortalHomework,
} from "../api"

function FileLinks({
  files,
}: {
  files: { fileId: string; name: string; url: string | null }[]
}) {
  return (
    <div className="flex flex-wrap gap-3 text-xs">
      {files.map((file) =>
        file.url ? (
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
        ) : (
          <span key={file.fileId}>{file.name}</span>
        )
      )}
    </div>
  )
}

/**
 * Under one homework: what was handed in and the teacher's feedback, or a
 * form to hand it in online (files and/or a note). Handing in again is
 * allowed until the teacher has checked it.
 */
export function HandIn({
  studentId,
  homework: h,
}: {
  studentId: string
  homework: PortalHomework
}) {
  const t = useTranslations("portal.handIn")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState("")
  const [files, setFiles] = useState<File[]>([])
  const input = useRef<HTMLInputElement>(null)
  const sub = h.submission

  const send = useMutation({
    mutationFn: async () => {
      const fileIds: string[] = []
      for (const file of files) {
        fileIds.push((await uploadHomeworkWork(studentId, file)).fileId)
      }
      return handInHomework(studentId, h.id, {
        fileIds,
        note: note.trim() || undefined,
      })
    },
    onSuccess: async () => {
      toast.add({ title: t("done"), type: "success" })
      setOpen(false)
      setFiles([])
      setNote("")
      await queryClient.invalidateQueries({
        queryKey: childHomeworkQuery(studentId).queryKey,
      })
    },
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })

  return (
    <div className="flex flex-col gap-2 border-t pt-2">
      {sub && (
        <div className="flex flex-col gap-1 text-sm">
          <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {sub.source === "online"
              ? t("handedInOn", { date: f.dateTime(sub.handedInAt) })
              : t("markedInClass")}
            {sub.late && <Badge variant="destructive">{t("late")}</Badge>}
          </span>
          {sub.note && (
            <p className="whitespace-pre-line text-muted-foreground">
              {sub.note}
            </p>
          )}
          {sub.files.length > 0 && <FileLinks files={sub.files} />}
          {sub.checkedAt && (
            <div className="rounded-md bg-muted px-3 py-2">
              <span className="text-xs font-medium">
                {sub.grade
                  ? t("checkedGrade", { grade: sub.grade })
                  : t("checked")}
              </span>
              {sub.feedback && (
                <p className="text-sm whitespace-pre-line">{sub.feedback}</p>
              )}
            </div>
          )}
        </div>
      )}
      {!sub?.checkedAt && !open && (
        <Button
          size="sm"
          variant={sub ? "ghost" : "outline"}
          className="self-start"
          onClick={() => setOpen(true)}
        >
          <SendIcon data-icon="inline-start" />
          {sub?.source === "online" ? t("again") : t("handIn")}
        </Button>
      )}
      {open && (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`note-${h.id}`} className="text-xs">
            {t("note")}
          </Label>
          <Textarea
            id={`note-${h.id}`}
            rows={2}
            maxLength={2000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => input.current?.click()}
            >
              <PaperclipIcon data-icon="inline-start" />
              {files.length === 0
                ? t("addFiles")
                : t("filesChosen", { n: files.length })}
            </Button>
            <input
              ref={input}
              type="file"
              accept={LEARNING_ACCEPT}
              multiple
              className="sr-only"
              tabIndex={-1}
              onChange={(e) =>
                setFiles([...(e.target.files ?? [])].slice(0, 5))
              }
            />
            <Button
              size="sm"
              disabled={(!files.length && !note.trim()) || send.isPending}
              onClick={() => send.mutate()}
            >
              {send.isPending ? t("sending") : t("send")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              {t("cancel")}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t("types")}</p>
        </div>
      )}
    </div>
  )
}

/** Worksheets, notes and test papers shared with the child's section. */
export function ChildStudyMaterials({ studentId }: { studentId: string }) {
  const t = useTranslations("portal.studyMaterials")
  const tk = useTranslations("studyMaterials.kinds")
  const f = useSchoolFormat()
  const list = useQuery(childStudyMaterialsQuery(studentId))
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("title")}</h2>
        </CardTitle>
        <CardDescription>{t("hint")}</CardDescription>
      </CardHeader>
      <CardContent>
        {list.isPending ? (
          <Skeleton className="h-24" />
        ) : !list.data?.length ? (
          <p className="text-sm text-muted-foreground">{t("none")}</p>
        ) : (
          <ul className="flex flex-col divide-y">
            {list.data.map((m) => (
              <li
                key={m.id}
                className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex items-start gap-2">
                  <FileTextIcon className="mt-0.5 size-4 text-muted-foreground" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-xs font-medium text-primary">
                      {m.subjectName}
                    </span>
                    <span className="font-medium">{m.title}</span>
                  </span>
                  <Badge variant="outline">{tk(m.kind)}</Badge>
                </div>
                {m.description && (
                  <p className="ms-6 text-sm whitespace-pre-line text-muted-foreground">
                    {m.description}
                  </p>
                )}
                <div className="ms-6 flex flex-wrap items-center gap-3">
                  <span className="text-xs text-muted-foreground">
                    {f.date(m.createdAt)}
                  </span>
                  <FileLinks files={m.files} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
