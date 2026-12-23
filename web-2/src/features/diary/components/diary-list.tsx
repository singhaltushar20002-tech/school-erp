"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  CheckCheckIcon,
  MessageSquareIcon,
  NotebookPenIcon,
  PaperclipIcon,
  PlusIcon,
} from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useRef, useState } from "react"

import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Skeleton } from "~/components/ui/skeleton"
import { Switch } from "~/components/ui/switch"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { Can } from "~/features/access/can"
import { LEARNING_ACCEPT } from "~/features/homework/api"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"

import {
  DIARY_CATEGORIES,
  diaryKeys,
  diaryListQuery,
  diarySectionsQuery,
  diaryStudentsQuery,
  uploadDiaryFile,
  writeDiaryNote,
  type DiaryCategory,
} from "../api"

/** `/dashboard/diary`: notes to families, newest first. */
export function DiaryList() {
  const t = useTranslations("diary")
  const f = useSchoolFormat()
  const [sectionId, setSectionId] = useState("")
  const [category, setCategory] = useState("")
  const [writing, setWriting] = useState(false)
  const sections = useQuery(diarySectionsQuery())
  const list = useQuery(diaryListQuery(sectionId, category))
  const rows = list.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          aria-label={t("section")}
          value={sectionId}
          onChange={(e) => setSectionId(e.target.value)}
        >
          <NativeSelectOption value="">{t("allSections")}</NativeSelectOption>
          {(sections.data ?? []).map((s) => (
            <NativeSelectOption key={s.sectionId} value={s.sectionId}>
              {s.className} {s.sectionName}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <NativeSelect
          aria-label={t("category")}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <NativeSelectOption value="">{t("allCategories")}</NativeSelectOption>
          {DIARY_CATEGORIES.map((c) => (
            <NativeSelectOption key={c} value={c}>
              {t(`categories.${c}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Can permission="homework:manage">
          <Button className="ms-auto" onClick={() => setWriting(true)}>
            <PlusIcon data-icon="inline-start" />
            {t("write")}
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
          {rows.map((d) => (
            <li key={d.id}>
              <Link
                href={`/dashboard/diary/${d.id}`}
                className="flex flex-wrap items-start gap-3 px-4 py-3 hover:bg-muted/50"
              >
                <NotebookPenIcon className="mt-0.5 size-5 text-muted-foreground" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium">{d.title}</span>
                  <span className="line-clamp-1 text-sm text-muted-foreground">
                    {d.body}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {d.className} {d.sectionName}
                    {d.studentIds.length > 0 &&
                      ` · ${t("someStudents", { n: d.studentIds.length })}`}
                    {" · "}
                    {f.date(d.entryDate)}
                    {d.authorName && ` · ${d.authorName}`}
                  </span>
                </span>
                <span className="flex items-center gap-3 text-sm text-muted-foreground">
                  {d.files > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <PaperclipIcon className="size-3.5" />
                      {d.files}
                    </span>
                  )}
                  {d.needsSignature && (
                    <span
                      className="inline-flex items-center gap-1"
                      title={t("seenBy")}
                    >
                      <CheckCheckIcon className="size-3.5" />
                      {d.seen}
                    </span>
                  )}
                  {d.allowReply && (
                    <span
                      className="inline-flex items-center gap-1"
                      title={t("repliesLabel")}
                    >
                      <MessageSquareIcon className="size-3.5" />
                      {d.replies}
                    </span>
                  )}
                </span>
                <Badge variant="outline">{t(`categories.${d.category}`)}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {writing && (
        <WriteDialog
          defaultSection={sectionId}
          onClose={() => setWriting(false)}
        />
      )}
    </div>
  )
}

function WriteDialog({
  defaultSection,
  onClose,
}: {
  defaultSection: string
  onClose: () => void
}) {
  const t = useTranslations("diary")
  const queryClient = useQueryClient()
  const sections = useQuery(diarySectionsQuery())
  const [sectionId, setSectionId] = useState(defaultSection)
  const [everyone, setEveryone] = useState(true)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [category, setCategory] = useState<DiaryCategory>("note")
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [needsSignature, setNeedsSignature] = useState(true)
  const [allowReply, setAllowReply] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const input = useRef<HTMLInputElement>(null)
  const students = useQuery({
    ...diaryStudentsQuery(sectionId),
    enabled: !!sectionId && !everyone,
  })

  const save = useMutation({
    mutationFn: async () => {
      const fileIds: string[] = []
      for (const file of files) {
        fileIds.push((await uploadDiaryFile(file)).fileId)
      }
      return writeDiaryNote({
        sectionId,
        studentIds: everyone ? [] : [...picked],
        category,
        title: title.trim(),
        body: body.trim(),
        fileIds,
        needsSignature,
        allowReply,
      })
    },
    onSuccess: async () => {
      toast.add({ title: t("sent"), type: "success" })
      await queryClient.invalidateQueries({ queryKey: diaryKeys.all })
      onClose()
    },
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })

  const valid =
    sectionId && title.trim() && body.trim() && (everyone || picked.size > 0)

  return (
    <Dialog open onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("writeTitle")}</DialogTitle>
          <DialogDescription>{t("writeHint")}</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[65vh] flex-col gap-3 overflow-y-auto pe-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dy-section">{t("section")}</Label>
              <NativeSelect
                id="dy-section"
                className="w-full"
                value={sectionId}
                onChange={(e) => {
                  setSectionId(e.target.value)
                  setPicked(new Set())
                }}
              >
                <NativeSelectOption value="">{t("pick")}</NativeSelectOption>
                {(sections.data ?? []).map((s) => (
                  <NativeSelectOption key={s.sectionId} value={s.sectionId}>
                    {s.className} {s.sectionName}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dy-category">{t("category")}</Label>
              <NativeSelect
                id="dy-category"
                className="w-full"
                value={category}
                onChange={(e) => setCategory(e.target.value as DiaryCategory)}
              >
                {DIARY_CATEGORIES.map((c) => (
                  <NativeSelectOption key={c} value={c}>
                    {t(`categories.${c}`)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch
              aria-label={t("wholeSection")}
              checked={everyone}
              onCheckedChange={setEveryone}
            />
            {t("wholeSection")}
          </label>
          {!everyone && sectionId && (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1 text-sm font-medium">
                {t("students")}
              </legend>
              {students.isPending ? (
                <Skeleton className="h-24" />
              ) : (
                <div className="grid max-h-48 grid-cols-2 gap-x-4 gap-y-1.5 overflow-y-auto rounded-lg border p-2">
                  {(students.data ?? []).map((s) => (
                    <label
                      key={s.studentId}
                      className="flex items-center gap-2 text-sm"
                    >
                      <Checkbox
                        checked={picked.has(s.studentId)}
                        onCheckedChange={(on) =>
                          setPicked((p) => {
                            const next = new Set(p)
                            if (on) next.add(s.studentId)
                            else next.delete(s.studentId)
                            return next
                          })
                        }
                      />
                      <span className="truncate">
                        {s.rollNo && (
                          <span className="text-muted-foreground">
                            {s.rollNo}.{" "}
                          </span>
                        )}
                        {s.name}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="dy-title">{t("titleLabel")}</Label>
            <Input
              id="dy-title"
              maxLength={200}
              placeholder={t("titlePlaceholder")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="dy-body">{t("message")}</Label>
            <Textarea
              id="dy-body"
              rows={4}
              maxLength={4000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch
              aria-label={t("askSignature")}
              checked={needsSignature}
              onCheckedChange={setNeedsSignature}
            />
            {t("askSignature")}
          </label>
          <label className="flex items-center gap-2 text-sm">
            <Switch
              aria-label={t("allowReply")}
              checked={allowReply}
              onCheckedChange={setAllowReply}
            />
            {t("allowReply")}
          </label>
          <div className="flex flex-col gap-1.5">
            <Button
              type="button"
              variant="outline"
              className="self-start"
              onClick={() => input.current?.click()}
            >
              <PaperclipIcon data-icon="inline-start" />
              {files.length === 0
                ? t("attach")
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
            {files.length > 0 && (
              <ul className="text-xs text-muted-foreground">
                {files.map((file) => (
                  <li key={file.name}>{file.name}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            disabled={!valid || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending ? t("sending") : t("send")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
