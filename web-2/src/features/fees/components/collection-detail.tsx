"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { ArrowLeftIcon, BellIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useState } from "react"

import { Badge } from "~/components/ui/badge"
import { Button, buttonVariants } from "~/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { Label } from "~/components/ui/label"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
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
import { StatGrid, StatTile } from "~/features/dashboard/components/stat-tile"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"

import {
  billCollectionStudents,
  cancelCollection,
  closeCollection,
  collectionKeys,
  collectionQuery,
  deleteCollection,
  openCollection,
  remindCollection,
  type CollectionMember,
} from "../collections-api"
import { STATUS_VARIANT } from "./collections-screen"

type Filter = "all" | "unpaid" | "paid" | "pending" | "declined"

const matches = (m: CollectionMember, f: Filter) =>
  f === "all" ||
  (f === "paid" && m.paid) ||
  (f === "unpaid" && m.status === "billed" && !m.paid) ||
  (f === "pending" && m.status === "pending") ||
  (f === "declined" && m.status === "declined")

/** `/dashboard/fees/events/:id`: totals, actions and who has paid. */
export function CollectionDetail({ id }: { id: string }) {
  const t = useTranslations("fees.events")
  const f = useSchoolFormat()
  const router = useRouter()
  const queryClient = useQueryClient()
  const c = useQuery(collectionQuery(id))
  const [filter, setFilter] = useState<Filter>("all")
  const [cancelling, setCancelling] = useState(false)

  const run = useMutation({
    mutationFn: ({ fn }: { fn: () => Promise<unknown>; done: string }) => fn(),
    onSuccess: async (_, { done }) => {
      toast.add({ title: done, type: "success" })
      await queryClient.invalidateQueries({ queryKey: collectionKeys.all })
    },
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })

  if (c.isPending) return <Skeleton className="h-96 rounded-xl" />
  if (c.isError || !c.data) return null
  const d = c.data
  const rows = d.members.filter((m) => matches(m, filter))
  const live = d.status === "open" || d.status === "closed"

  return (
    <div className="flex flex-col gap-4">
      <Link
        href="/dashboard/fees/events"
        className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeftIcon className="size-4" />
        {t("back")}
      </Link>
      <header className="flex flex-wrap items-start gap-3">
        <div className="me-auto">
          <h1 className="font-display text-2xl font-semibold">{d.title}</h1>
          <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Badge variant={STATUS_VARIANT[d.status]}>
              {t(`statuses.${d.status}`)}
            </Badge>
            {t(`modes.${d.mode}`)} · {f.money(d.amount)} ·{" "}
            {t("dueOn", { date: f.date(d.dueDate) })}
          </p>
          {d.description && (
            <p className="mt-1 max-w-prose text-sm">{d.description}</p>
          )}
        </div>
        <Can permission="fees:bill">
          <div className="flex flex-wrap gap-2">
            {d.status === "draft" && (
              <>
                <Button
                  variant="outline"
                  disabled={run.isPending}
                  onClick={() =>
                    run.mutate({
                      fn: async () => {
                        await deleteCollection(id)
                        router.push("/dashboard/fees/events")
                      },
                      done: t("deleted"),
                    })
                  }
                >
                  {t("delete")}
                </Button>
                <Button
                  disabled={run.isPending}
                  onClick={() =>
                    run.mutate({
                      fn: () => openCollection(id),
                      done:
                        d.mode === "required" ? t("openedBilled") : t("opened"),
                    })
                  }
                >
                  {d.mode === "required" ? t("openBill") : t("open")}
                </Button>
              </>
            )}
            {live && (
              <Button
                variant="outline"
                disabled={run.isPending || d.totals.billed === d.totals.paid}
                onClick={() =>
                  run.mutate({
                    fn: () => remindCollection(id),
                    done: t("reminded"),
                  })
                }
              >
                <BellIcon data-icon="inline-start" />
                {t("remind")}
              </Button>
            )}
            {d.status === "open" && (
              <Button
                variant="outline"
                disabled={run.isPending}
                onClick={() =>
                  run.mutate({
                    fn: () => closeCollection(id),
                    done: t("closedMsg"),
                  })
                }
              >
                {t("close")}
              </Button>
            )}
            {live && (
              <Button
                variant="ghost"
                className="text-destructive"
                disabled={run.isPending}
                onClick={() => setCancelling(true)}
              >
                {t("cancelAll")}
              </Button>
            )}
          </div>
        </Can>
      </header>

      {d.status === "draft" ? (
        <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
          {d.mode === "required" ? t("draftRequired") : t("draftOptional")}
        </p>
      ) : (
        <>
          <StatGrid>
            <StatTile
              label={t("collected")}
              value={f.moneyShort(d.totals.collected)}
              hint={t("ofExpected", {
                amount: f.moneyShort(d.totals.expected),
              })}
            />
            <StatTile
              label={t("outstanding")}
              value={f.moneyShort(d.totals.outstanding)}
            />
            <StatTile
              label={t("paidStudents")}
              value={t("paidOf", {
                paid: f.number(d.totals.paid),
                billed: f.number(d.totals.billed),
              })}
            />
            {d.mode === "optional" && (
              <StatTile
                label={t("answers")}
                value={f.number(d.totals.pending)}
                hint={t("declinedN", { n: f.number(d.totals.declined) })}
              />
            )}
          </StatGrid>

          <div className="flex items-center gap-2">
            <Label htmlFor="ev-filter" className="text-sm">
              {t("show")}
            </Label>
            <NativeSelect
              id="ev-filter"
              size="sm"
              value={filter}
              onChange={(e) => setFilter(e.target.value as Filter)}
            >
              {(["all", "unpaid", "paid", "pending", "declined"] as const).map(
                (k) => (
                  <NativeSelectOption key={k} value={k}>
                    {t(`filters.${k}`)}
                  </NativeSelectOption>
                )
              )}
            </NativeSelect>
          </div>
          <div className="rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("student")}</TableHead>
                  <TableHead>{t("classSection")}</TableHead>
                  <TableHead>{t("state")}</TableHead>
                  <TableHead className="text-right">
                    {t("outstanding")}
                  </TableHead>
                  <TableHead>
                    <span className="sr-only">{t("actions")}</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>
                      <span className="font-medium">{m.studentName}</span>
                      <span className="block font-mono text-xs text-muted-foreground">
                        {m.admissionNumber}
                      </span>
                    </TableCell>
                    <TableCell className="text-sm">
                      {[m.className, m.sectionName].filter(Boolean).join(" ")}
                    </TableCell>
                    <TableCell>
                      <MemberBadge member={m} />
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {m.status === "billed" ? f.money(m.outstanding) : "—"}
                    </TableCell>
                    <TableCell className="w-0 text-right whitespace-nowrap">
                      {d.status === "open" && m.status !== "billed" && (
                        <Can permission="fees:bill">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={run.isPending}
                            onClick={() =>
                              run.mutate({
                                fn: () =>
                                  billCollectionStudents(id, [m.studentId]),
                                done: t("billedOne", { name: m.studentName }),
                              })
                            }
                          >
                            {t("bill")}
                          </Button>
                        </Can>
                      )}
                      {m.status === "billed" && !m.paid && (
                        <Can permission="fees:collect">
                          <Link
                            href={`/dashboard/fees/collect?student=${m.studentId}`}
                            className={buttonVariants({
                              size: "sm",
                              variant: "outline",
                            })}
                          >
                            {t("collect")}
                          </Link>
                        </Can>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {cancelling && (
        <CancelDialog
          busy={run.isPending}
          onClose={() => setCancelling(false)}
          onConfirm={(reason) =>
            run.mutate(
              { fn: () => cancelCollection(id, reason), done: t("cancelled") },
              { onSettled: () => setCancelling(false) }
            )
          }
        />
      )}
    </div>
  )
}

function MemberBadge({ member }: { member: CollectionMember }) {
  const t = useTranslations("fees.events.memberStates")
  if (member.status === "pending")
    return <Badge variant="outline">{t("pending")}</Badge>
  if (member.status === "declined")
    return <Badge variant="secondary">{t("declined")}</Badge>
  return member.paid ? (
    <Badge>{t("paid")}</Badge>
  ) : (
    <Badge variant="destructive">{t("unpaid")}</Badge>
  )
}

function CancelDialog({
  busy,
  onClose,
  onConfirm,
}: {
  busy: boolean
  onClose: () => void
  onConfirm: (reason: string) => void
}) {
  const t = useTranslations("fees.events")
  const [reason, setReason] = useState("")
  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("cancelTitle")}</DialogTitle>
          <DialogDescription>{t("cancelHint")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ev-reason">{t("reason")}</Label>
          <Textarea
            id="ev-reason"
            rows={2}
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("keep")}
          </Button>
          <Button
            variant="destructive"
            disabled={!reason.trim() || busy}
            onClick={() => onConfirm(reason.trim())}
          >
            {t("cancelConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
