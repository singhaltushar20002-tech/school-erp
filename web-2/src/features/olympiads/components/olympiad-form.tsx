"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { PaperclipIcon, XIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useRef, useState } from "react"

import { Button } from "~/components/ui/button"
import { Card, CardContent } from "~/components/ui/card"
import { Checkbox } from "~/components/ui/checkbox"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { Skeleton } from "~/components/ui/skeleton"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { LEARNING_ACCEPT } from "~/features/homework/api"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { currencySymbol } from "~/lib/format"

import {
  olympiadKeys,
  olympiadQuery,
  olympiadSectionsQuery,
  saveOlympiad,
  uploadOlympiadFile,
  type OlympiadDetail,
} from "../api"

/** `/dashboard/olympiads/new` and `/[id]/edit` (drafts only). */
export function OlympiadFormPage({ id }: { id?: string }) {
  const existing = useQuery({ ...olympiadQuery(id ?? ""), enabled: !!id })
  if (id && existing.isPending) return <Skeleton className="h-96 rounded-xl" />
  if (id && existing.isError) return null
  return <OlympiadForm initial={existing.data} />
}

function OlympiadForm({ initial }: { initial?: OlympiadDetail }) {
  const t = useTranslations("olympiads")
  const f = useSchoolFormat()
  const router = useRouter()
  const queryClient = useQueryClient()
  const options = useQuery(olympiadSectionsQuery())
  const [title, setTitle] = useState(initial?.title ?? "")
  const [organiser, setOrganiser] = useState(initial?.organiser ?? "")
  const [subject, setSubject] = useState(initial?.subject ?? "")
  const [description, setDescription] = useState(initial?.description ?? "")
  const [website, setWebsite] = useState(initial?.website ?? "")
  const [examDate, setExamDate] = useState(initial?.examDate ?? "")
  const [deadline, setDeadline] = useState(initial?.registrationDeadline ?? "")
  const [fee, setFee] = useState(initial ? String(initial.fee / 100) : "")
  const [sections, setSections] = useState<Set<string>>(
    () => new Set(initial?.sectionIds ?? [])
  )
  const [kept, setKept] = useState(initial?.fileLinks ?? [])
  const [files, setFiles] = useState<File[]>([])
  const input = useRef<HTMLInputElement>(null)

  const save = useMutation({
    mutationFn: async () => {
      const fileIds = kept.map((k) => k.fileId)
      for (const file of files) {
        fileIds.push((await uploadOlympiadFile(file)).fileId)
      }
      return saveOlympiad(initial?.id ?? null, {
        title: title.trim(),
        organiser: organiser.trim(),
        subject: subject.trim(),
        description: description.trim(),
        ...(website.trim() && { website: website.trim() }),
        examDate,
        registrationDeadline: deadline,
        fee: Math.round(Number(fee || 0) * 100),
        sectionIds: [...sections],
        fileIds,
      })
    },
    onSuccess: async (saved) => {
      toast.add({ title: t("saved"), type: "success" })
      await queryClient.invalidateQueries({ queryKey: olympiadKeys.all })
      router.push(`/dashboard/olympiads/${saved.id}`)
    },
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })

  const feeValue = Number(fee || 0)
  const datesOk = !!examDate && !!deadline && deadline <= examDate
  const valid =
    title.trim() &&
    organiser.trim() &&
    datesOk &&
    Number.isFinite(feeValue) &&
    feeValue >= 0 &&
    sections.size > 0 &&
    kept.length + files.length <= 10

  const byClass = new Map<
    string,
    { sectionId: string; sectionName: string }[]
  >()
  for (const s of options.data?.sections ?? []) {
    byClass.set(s.className, [...(byClass.get(s.className) ?? []), s])
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="ol-title">{t("titleLabel")}</Label>
            <Input
              id="ol-title"
              maxLength={200}
              placeholder={t("titlePlaceholder")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ol-organiser">{t("organiser")}</Label>
            <Input
              id="ol-organiser"
              maxLength={200}
              placeholder={t("organiserPlaceholder")}
              value={organiser}
              onChange={(e) => setOrganiser(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ol-subject">{t("subject")}</Label>
            <Input
              id="ol-subject"
              maxLength={120}
              placeholder={t("subjectPlaceholder")}
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ol-exam">{t("examDate")}</Label>
            <Input
              id="ol-exam"
              type="date"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ol-deadline">{t("deadline")}</Label>
            <Input
              id="ol-deadline"
              type="date"
              max={examDate || undefined}
              aria-invalid={!!examDate && !!deadline && !datesOk}
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
            />
            {examDate && deadline && !datesOk && (
              <p className="text-xs text-destructive">{t("deadlineAfter")}</p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ol-fee">
              {t("feeLabel", { symbol: currencySymbol(f.currency) })}
            </Label>
            <Input
              id="ol-fee"
              type="number"
              min={0}
              step="0.01"
              inputMode="decimal"
              placeholder="0"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {feeValue > 0 && options.data && !options.data.canBill
                ? t("feeNeedsBilling")
                : t("feeHint")}
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ol-website">{t("website")}</Label>
            <Input
              id="ol-website"
              type="url"
              maxLength={500}
              placeholder={t("websitePlaceholder")}
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="ol-description">{t("details")}</Label>
            <Textarea
              id="ol-description"
              rows={4}
              maxLength={4000}
              placeholder={t("detailsPlaceholder")}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{t("sections")}</legend>
          {options.isPending ? (
            <Skeleton className="h-16" />
          ) : (
            <div className="flex flex-col gap-2 rounded-lg border p-3">
              {[...byClass].map(([className, list]) => (
                <div
                  key={className}
                  className="flex flex-wrap items-center gap-3"
                >
                  <span className="w-20 text-sm text-muted-foreground">
                    {className}
                  </span>
                  {list.map((s) => (
                    <label
                      key={s.sectionId}
                      className="flex items-center gap-1.5 text-sm"
                    >
                      <Checkbox
                        checked={sections.has(s.sectionId)}
                        onCheckedChange={(on) =>
                          setSections((prev) => {
                            const next = new Set(prev)
                            if (on) next.add(s.sectionId)
                            else next.delete(s.sectionId)
                            return next
                          })
                        }
                      />
                      {s.sectionName}
                    </label>
                  ))}
                </div>
              ))}
            </div>
          )}
        </fieldset>

        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t("files")}</span>
          <p className="text-xs text-muted-foreground">{t("filesHint")}</p>
          {(kept.length > 0 || files.length > 0) && (
            <ul className="flex flex-col gap-1 text-sm">
              {kept.map((k) => (
                <li key={k.fileId} className="flex items-center gap-2">
                  {k.name}
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={t("removeFile", { name: k.name })}
                    onClick={() =>
                      setKept((list) =>
                        list.filter((x) => x.fileId !== k.fileId)
                      )
                    }
                  >
                    <XIcon />
                  </Button>
                </li>
              ))}
              {files.map((file, i) => (
                <li
                  key={`${file.name}-${i}`}
                  className="flex items-center gap-2"
                >
                  {file.name}
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={t("removeFile", { name: file.name })}
                    onClick={() =>
                      setFiles((list) => list.filter((_, j) => j !== i))
                    }
                  >
                    <XIcon />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Button
            type="button"
            variant="outline"
            className="self-start"
            disabled={kept.length + files.length >= 10}
            onClick={() => input.current?.click()}
          >
            <PaperclipIcon data-icon="inline-start" />
            {t("attach")}
          </Button>
          <input
            ref={input}
            type="file"
            accept={LEARNING_ACCEPT}
            multiple
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              const picked = [...(e.target.files ?? [])]
              setFiles((list) =>
                [...list, ...picked].slice(0, 10 - kept.length)
              )
              e.target.value = ""
            }}
          />
        </div>

        <div className="flex gap-2">
          <Button
            disabled={!valid || save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending ? t("saving") : t("saveDraft")}
          </Button>
          <Button variant="outline" onClick={() => router.back()}>
            {t("cancel")}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
