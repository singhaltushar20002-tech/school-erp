"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { PlusIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useState } from "react"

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
import { Skeleton } from "~/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { Can } from "~/features/access/can"
import {
  classesQuery,
  currentSessionQuery,
  sectionsQuery,
} from "~/features/academics/api"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { Pager } from "~/features/shell/components/pager"
import { isApiError } from "~/lib/api/errors"
import { currencySymbol } from "~/lib/format"

import {
  collectionKeys,
  collectionsQuery,
  createCollection,
  type CollectionMode,
  type CollectionStatus,
} from "../collections-api"

export const STATUS_VARIANT: Record<
  CollectionStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  draft: "outline",
  open: "default",
  closed: "secondary",
  cancelled: "destructive",
}

/**
 * `/dashboard/fees/events`: money for trips, events and activities. A
 * draft is opened to bill its classes (or let families join), and every
 * bill is an ordinary invoice: paid online or at the counter.
 */
export function CollectionsScreen() {
  const t = useTranslations("fees.events")
  const f = useSchoolFormat()
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const list = useQuery(collectionsQuery(page))
  const rows = list.data?.items ?? []

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Can permission="fees:bill">
          <Button onClick={() => setCreating(true)}>
            <PlusIcon data-icon="inline-start" />
            {t("new")}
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
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("title")}</TableHead>
                <TableHead>{t("status")}</TableHead>
                <TableHead className="text-right">{t("amount")}</TableHead>
                <TableHead className="hidden md:table-cell">
                  {t("dueDate")}
                </TableHead>
                <TableHead className="text-right">{t("progress")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link
                      href={`/dashboard/fees/events/${c.id}`}
                      className="font-medium hover:underline"
                    >
                      {c.title}
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      {t(`modes.${c.mode}`)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant={STATUS_VARIANT[c.status]}>
                      {t(`statuses.${c.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {f.money(c.amount)}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {f.date(c.dueDate)}
                  </TableCell>
                  <TableCell className="text-right text-sm tabular-nums">
                    {c.status === "draft"
                      ? "—"
                      : t("paidOf", {
                          paid: f.number(c.counts.paid),
                          billed: f.number(c.counts.billed),
                        })}
                    {c.mode === "optional" && c.status !== "draft" && (
                      <span className="block text-xs text-muted-foreground">
                        {t("waiting", { n: f.number(c.counts.pending) })}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <Pager
        page={page}
        pages={list.data?.meta.totalPages ?? 1}
        onPage={setPage}
      />
      {creating && <NewCollectionDialog onClose={() => setCreating(false)} />}
    </div>
  )
}

function NewCollectionDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("fees.events")
  const f = useSchoolFormat()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [amount, setAmount] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [mode, setMode] = useState<CollectionMode>("optional")
  const [sections, setSections] = useState<Set<string>>(new Set())
  const paise = Math.round(Number(amount) * 100)
  const valid =
    title.trim() &&
    paise > 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(dueDate) &&
    sections.size > 0

  const save = useMutation({
    mutationFn: () =>
      createCollection({
        title: title.trim(),
        description: description.trim() || undefined,
        amount: paise,
        dueDate,
        mode,
        sectionIds: [...sections],
      }),
    onSuccess: async (c) => {
      await queryClient.invalidateQueries({ queryKey: collectionKeys.all })
      toast.add({ title: t("created"), type: "success" })
      onClose()
      router.push(`/dashboard/fees/events/${c.id}`)
    },
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })

  return (
    <Dialog open onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("newTitle")}</DialogTitle>
          <DialogDescription>{t("newHint")}</DialogDescription>
        </DialogHeader>
        <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto pe-1">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ev-title">{t("title")}</Label>
            <Input
              id="ev-title"
              maxLength={120}
              placeholder={t("titlePlaceholder")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ev-desc">{t("description")}</Label>
            <Textarea
              id="ev-desc"
              rows={2}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ev-amount">
                {t("amountPer", { symbol: currencySymbol(f.currency) })}
              </Label>
              <Input
                id="ev-amount"
                type="number"
                min={1}
                step="0.01"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="ev-due">{t("dueDate")}</Label>
              <Input
                id="ev-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>
          <fieldset className="flex flex-col gap-1.5">
            <legend className="mb-1.5 text-sm font-medium">{t("mode")}</legend>
            {(["optional", "required"] as const).map((m) => (
              <label key={m} className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="ev-mode"
                  className="mt-1"
                  checked={mode === m}
                  onChange={() => setMode(m)}
                />
                <span>
                  <span className="font-medium">{t(`modes.${m}`)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {t(`modeHints.${m}`)}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          <SectionPicker value={sections} onChange={setSections} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            disabled={!valid || save.isPending}
            onClick={() => save.mutate()}
          >
            {t("saveDraft")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Classes of the current session, each with its sections. */
function SectionPicker({
  value,
  onChange,
}: {
  value: Set<string>
  onChange: (next: Set<string>) => void
}) {
  const t = useTranslations("fees.events")
  const session = useQuery(currentSessionQuery())
  const classes = useQuery(classesQuery())
  const sections = useQuery({
    ...sectionsQuery(session.data?.id ?? ""),
    enabled: !!session.data?.id,
  })
  if (!classes.data || !sections.data) return <Skeleton className="h-32" />
  const groups = classes.data
    .map((c) => ({
      ...c,
      sections: sections.data.filter((s) => s.classId === c.id && s.isActive),
    }))
    .filter((c) => c.sections.length > 0)
  const set = (ids: string[], on: boolean) => {
    const next = new Set(value)
    for (const id of ids) {
      if (on) next.add(id)
      else next.delete(id)
    }
    onChange(next)
  }
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium">{t("who")}</legend>
      <ul className="flex flex-col gap-2 rounded-lg border p-3">
        {groups.map((c) => {
          const ids = c.sections.map((s) => s.id)
          const all = ids.every((id) => value.has(id))
          return (
            <li
              key={c.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-1"
            >
              <label className="flex w-28 items-center gap-2 text-sm font-medium">
                <Checkbox
                  checked={all}
                  aria-label={t("wholeClass", { name: c.name })}
                  onCheckedChange={(on) => set(ids, !!on)}
                />
                {c.name}
              </label>
              {c.sections.map((s) => (
                <label
                  key={s.id}
                  className="flex items-center gap-1.5 text-sm text-muted-foreground"
                >
                  <Checkbox
                    checked={value.has(s.id)}
                    aria-label={`${c.name} ${s.name}`}
                    onCheckedChange={(on) => set([s.id], !!on)}
                  />
                  {s.name}
                </label>
              ))}
            </li>
          )
        })}
      </ul>
    </fieldset>
  )
}
