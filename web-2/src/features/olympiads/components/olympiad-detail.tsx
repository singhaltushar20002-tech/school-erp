"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  DownloadIcon,
  ExternalLinkIcon,
  FileSpreadsheetIcon,
  PencilIcon,
} from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useState } from "react"

import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Card, CardContent } from "~/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { Label } from "~/components/ui/label"
import { Skeleton } from "~/components/ui/skeleton"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { Can } from "~/features/access/can"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"

import {
  deleteOlympiad,
  olympiadAction,
  olympiadKeys,
  olympiadQuery,
  olympiadSectionsQuery,
  registrationsSheetUrl,
} from "../api"
import { StatusBadge } from "./olympiad-list"

/** `/dashboard/olympiads/[id]`: details, actions and registrations. */
export function OlympiadDetailPage({ id }: { id: string }) {
  const t = useTranslations("olympiads")
  const f = useSchoolFormat()
  const router = useRouter()
  const queryClient = useQueryClient()
  const query = useQuery(olympiadQuery(id))
  const options = useQuery(olympiadSectionsQuery())
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState("")

  const act = useMutation({
    mutationFn: (action: "publish" | "close" | "cancel" | "delete") =>
      action === "delete"
        ? deleteOlympiad(id)
        : olympiadAction(id, action, reason.trim()).then(() => undefined),
    onSuccess: async (_, action) => {
      toast.add({ title: t(`done.${action}`), type: "success" })
      setCancelling(false)
      await queryClient.invalidateQueries({ queryKey: olympiadKeys.all })
      if (action === "delete") router.replace("/dashboard/olympiads")
    },
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })

  if (query.isPending) return <Skeleton className="h-96 rounded-xl" />
  if (query.isError) return null
  const o = query.data
  const registered = o.roster.filter((r) => r.status === "registered")
  const withdrawn = o.roster.filter((r) => r.status === "withdrawn")
  const blockedByFee =
    o.status === "draft" && o.fee > 0 && options.data?.canBill === false

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-start gap-2">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-lg font-semibold">{o.title}</span>
              <span className="text-sm text-muted-foreground">
                {o.organiser}
                {o.subject && ` · ${o.subject}`}
              </span>
            </span>
            <StatusBadge status={o.status} />
          </div>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-muted-foreground">{t("examDate")}</dt>
              <dd>{f.date(o.examDate)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t("deadline")}</dt>
              <dd>{f.date(o.registrationDeadline)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t("fee")}</dt>
              <dd>{o.fee > 0 ? f.money(o.fee) : t("free")}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t("sections")}</dt>
              <dd className="flex flex-wrap gap-1">
                {o.sections.map((s) => (
                  <Badge key={s.sectionId} variant="outline">
                    {s.className} {s.sectionName}
                  </Badge>
                ))}
              </dd>
            </div>
          </dl>
          {o.description && (
            <p className="text-sm whitespace-pre-line">{o.description}</p>
          )}
          {(o.fileLinks.length > 0 || o.website) && (
            <div className="flex flex-wrap gap-3 text-sm">
              {o.fileLinks.map((file) => (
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
              {o.website && (
                <a
                  href={o.website}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  <ExternalLinkIcon className="size-3.5" />
                  {t("websiteLink")}
                </a>
              )}
            </div>
          )}
          <Can permission="homework:manage">
            <div className="flex flex-wrap gap-2 border-t pt-3">
              {o.status === "draft" && (
                <>
                  <Button
                    disabled={act.isPending || blockedByFee}
                    onClick={() => act.mutate("publish")}
                  >
                    {t("publish")}
                  </Button>
                  <Button
                    variant="outline"
                    render={<Link href={`/dashboard/olympiads/${id}/edit`} />}
                    nativeButton={false}
                  >
                    <PencilIcon data-icon="inline-start" />
                    {t("edit")}
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={act.isPending}
                    onClick={() => {
                      if (window.confirm(t("deleteConfirm")))
                        act.mutate("delete")
                    }}
                  >
                    {t("delete")}
                  </Button>
                </>
              )}
              {o.status === "open" && (
                <Button
                  variant="outline"
                  disabled={act.isPending}
                  onClick={() => act.mutate("close")}
                >
                  {t("close")}
                </Button>
              )}
              {(o.status === "open" || o.status === "closed") && (
                <Button
                  variant="destructive"
                  disabled={act.isPending}
                  onClick={() => setCancelling(true)}
                >
                  {t("cancelOlympiad")}
                </Button>
              )}
            </div>
            {o.status === "draft" && (
              <p className="text-xs text-muted-foreground">
                {blockedByFee ? t("feeNeedsBilling") : t("publishHint")}
              </p>
            )}
          </Can>
        </CardContent>
      </Card>

      {o.status !== "draft" && (
        <section className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-medium text-muted-foreground">
              {t("registeredCount", { n: o.totals.registered })}
              {o.fee > 0 &&
                ` · ${t("paidCount", { n: o.totals.paid })} · ${t("collected", {
                  collected: f.money(o.totals.collected),
                  expected: f.money(o.totals.expected),
                })}`}
            </h2>
            {registered.length > 0 && (
              <a
                href={registrationsSheetUrl(id)}
                className="ms-auto inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
              >
                <FileSpreadsheetIcon className="size-3.5" />
                {t("download")}
              </a>
            )}
          </div>
          {o.roster.length === 0 ? (
            <p className="rounded-xl border bg-card px-4 py-6 text-center text-sm text-muted-foreground">
              {t("noneYet")}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full text-sm">
                <thead className="border-b text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 text-start">{t("student")}</th>
                    <th className="px-4 py-2 text-start">{t("class")}</th>
                    <th className="px-4 py-2 text-start">
                      {t("registeredOn")}
                    </th>
                    {o.fee > 0 && (
                      <th className="px-4 py-2 text-start">{t("fee")}</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {[...registered, ...withdrawn].map((r) => (
                    <tr
                      key={r.id}
                      className={
                        r.status === "withdrawn"
                          ? "text-muted-foreground"
                          : undefined
                      }
                    >
                      <td className="px-4 py-2">
                        {r.name}
                        <span className="ms-2 text-xs text-muted-foreground">
                          {r.admissionNumber}
                        </span>
                      </td>
                      <td className="px-4 py-2">
                        {r.className} {r.sectionName}
                      </td>
                      <td className="px-4 py-2">
                        {r.status === "withdrawn"
                          ? t("withdrawnOn", {
                              date: f.date(r.withdrawnAt ?? r.registeredAt),
                            })
                          : f.date(r.registeredAt)}
                      </td>
                      {o.fee > 0 && (
                        <td className="px-4 py-2">
                          {r.status === "withdrawn" ? (
                            "—"
                          ) : r.paid ? (
                            <span className="flex flex-wrap items-center gap-2">
                              <Badge variant="secondary">{t("paid")}</Badge>
                              {r.receiptNumber && (
                                <span className="text-xs text-muted-foreground">
                                  <span className="font-mono">
                                    {r.receiptNumber}
                                  </span>
                                  {r.paidAt && ` · ${f.date(r.paidAt)}`}
                                </span>
                              )}
                            </span>
                          ) : (
                            <Badge variant="destructive">
                              {t("due", { amount: f.money(r.outstanding) })}
                            </Badge>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <Dialog
        open={cancelling}
        onOpenChange={(open) => !open && !act.isPending && setCancelling(false)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("cancelTitle")}</DialogTitle>
            <DialogDescription>{t("cancelHint")}</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ol-reason">{t("reason")}</Label>
            <Textarea
              id="ol-reason"
              rows={2}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelling(false)}>
              {t("keep")}
            </Button>
            <Button
              variant="destructive"
              disabled={!reason.trim() || act.isPending}
              onClick={() => act.mutate("cancel")}
            >
              {t("cancelOlympiad")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
