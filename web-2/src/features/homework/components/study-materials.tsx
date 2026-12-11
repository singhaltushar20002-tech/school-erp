"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  DownloadIcon,
  FileTextIcon,
  PaperclipIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react"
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
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { Can } from "~/features/access/can"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"

import {
  deleteMaterial,
  homeworkOptionsQuery,
  LEARNING_ACCEPT,
  MATERIAL_KINDS,
  materialKeys,
  shareMaterial,
  studyMaterialQuery,
  studyMaterialsQuery,
  uploadMaterialFile,
  type MaterialKind,
  type StudyMaterial,
} from "../api"

/**
 * `/dashboard/study-materials`: worksheets, assignments, test papers and
 * notes shared with sections. Teachers share for the subjects they teach.
 */
export function StudyMaterials() {
  const t = useTranslations("studyMaterials")
  const f = useSchoolFormat()
  const [kind, setKind] = useState("")
  const [sharing, setSharing] = useState(false)
  const list = useQuery(studyMaterialsQuery(kind))
  const rows = list.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          aria-label={t("kind")}
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <NativeSelectOption value="">{t("allKinds")}</NativeSelectOption>
          {MATERIAL_KINDS.map((k) => (
            <NativeSelectOption key={k} value={k}>
              {t(`kinds.${k}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Can permission="homework:manage">
          <Button className="ms-auto" onClick={() => setSharing(true)}>
            <PlusIcon data-icon="inline-start" />
            {t("share")}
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
          {rows.map((m) => (
            <MaterialRow key={m.id} material={m} when={f.date(m.createdAt)} />
          ))}
        </ul>
      )}
      {sharing && <ShareDialog onClose={() => setSharing(false)} />}
    </div>
  )
}

function MaterialRow({
  material: m,
  when,
}: {
  material: StudyMaterial
  when: string
}) {
  const t = useTranslations("studyMaterials")
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const detail = useQuery({ ...studyMaterialQuery(m.id), enabled: open })
  const remove = useMutation({
    mutationFn: () => deleteMaterial(m.id),
    onSuccess: async () => {
      toast.add({ title: t("removed"), type: "success" })
      await queryClient.invalidateQueries({ queryKey: materialKeys.all })
    },
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })
  const files = detail.data?.files ?? m.files
  return (
    <li className="flex flex-col gap-2 px-4 py-3">
      <div className="flex flex-wrap items-start gap-3">
        <FileTextIcon className="mt-0.5 size-5 text-muted-foreground" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">{m.title}</span>
          <span className="text-xs text-muted-foreground">
            {m.subjectName} · {m.className} {m.sectionName} · {when}
          </span>
        </span>
        <Badge variant="outline">{t(`kinds.${m.kind}`)}</Badge>
        <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)}>
          {open ? t("hide") : t("files", { n: m.files.length })}
        </Button>
        <Can permission="homework:manage">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={t("remove", { title: m.title })}
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            <Trash2Icon />
          </Button>
        </Can>
      </div>
      {open && (
        <div className="ms-8 flex flex-col gap-1 text-sm">
          {m.description && (
            <p className="whitespace-pre-line text-muted-foreground">
              {m.description}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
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
                <span key={file.fileId} className="text-muted-foreground">
                  {file.name}
                </span>
              )
            )}
          </div>
        </div>
      )}
    </li>
  )
}

function ShareDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("studyMaterials")
  const queryClient = useQueryClient()
  const options = useQuery(homeworkOptionsQuery())
  const [subjectKey, setSubjectKey] = useState("")
  const [sections, setSections] = useState<Set<string>>(new Set())
  const [kind, setKind] = useState<MaterialKind>("worksheet")
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [files, setFiles] = useState<File[]>([])
  const input = useRef<HTMLInputElement>(null)

  // Subjects by class (class + subject name); sections offering each.
  const all = options.data ?? []
  const subjects = new Map<string, { label: string; classSubjectId: string }>()
  for (const o of all) {
    if (!subjects.has(o.classSubjectId)) {
      subjects.set(o.classSubjectId, {
        label: `${o.className} · ${o.subjectName}`,
        classSubjectId: o.classSubjectId,
      })
    }
  }
  const sectionChoices = all.filter((o) => o.classSubjectId === subjectKey)

  const save = useMutation({
    mutationFn: async () => {
      const fileIds: string[] = []
      for (const file of files) {
        fileIds.push((await uploadMaterialFile(file)).fileId)
      }
      return shareMaterial({
        sectionIds: [...sections],
        classSubjectId: subjectKey,
        kind,
        title: title.trim(),
        description: description.trim() || undefined,
        fileIds,
      })
    },
    onSuccess: async () => {
      toast.add({ title: t("shared"), type: "success" })
      await queryClient.invalidateQueries({ queryKey: materialKeys.all })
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
    subjectKey && sections.size > 0 && title.trim() && files.length > 0

  return (
    <Dialog open onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("shareTitle")}</DialogTitle>
          <DialogDescription>{t("shareHint")}</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto pe-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sm-subject">{t("subject")}</Label>
              <NativeSelect
                id="sm-subject"
                className="w-full"
                value={subjectKey}
                onChange={(e) => {
                  setSubjectKey(e.target.value)
                  setSections(
                    new Set(
                      all
                        .filter((o) => o.classSubjectId === e.target.value)
                        .map((o) => o.sectionId)
                    )
                  )
                }}
              >
                <NativeSelectOption value="">{t("pick")}</NativeSelectOption>
                {[...subjects.values()].map((s) => (
                  <NativeSelectOption
                    key={s.classSubjectId}
                    value={s.classSubjectId}
                  >
                    {s.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sm-kind">{t("kind")}</Label>
              <NativeSelect
                id="sm-kind"
                className="w-full"
                value={kind}
                onChange={(e) => setKind(e.target.value as MaterialKind)}
              >
                {MATERIAL_KINDS.map((k) => (
                  <NativeSelectOption key={k} value={k}>
                    {t(`kinds.${k}`)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
          </div>
          {sectionChoices.length > 0 && (
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1 text-sm font-medium">
                {t("sections")}
              </legend>
              <div className="flex flex-wrap gap-4">
                {sectionChoices.map((o) => (
                  <label
                    key={o.sectionId}
                    className="flex items-center gap-2 text-sm"
                  >
                    <Checkbox
                      aria-label={`${o.className} ${o.sectionName}`}
                      checked={sections.has(o.sectionId)}
                      onCheckedChange={(on) =>
                        setSections((s) => {
                          const next = new Set(s)
                          if (on) next.add(o.sectionId)
                          else next.delete(o.sectionId)
                          return next
                        })
                      }
                    />
                    {o.className} {o.sectionName}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sm-title">{t("titleLabel")}</Label>
            <Input
              id="sm-title"
              maxLength={200}
              placeholder={t("titlePlaceholder")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sm-desc">{t("description")}</Label>
            <Textarea
              id="sm-desc"
              rows={3}
              maxLength={4000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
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
                setFiles([...(e.target.files ?? [])].slice(0, 10))
              }
            />
            {files.length > 0 && (
              <ul className="text-xs text-muted-foreground">
                {files.map((file) => (
                  <li key={file.name}>{file.name}</li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">{t("fileTypes")}</p>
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
            {save.isPending ? t("sharing") : t("shareButton")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
