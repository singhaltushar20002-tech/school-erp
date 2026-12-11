"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { DownloadIcon, Trash2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"

import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Card, CardContent } from "~/components/ui/card"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { Can } from "~/features/access/can"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"

import { deleteDiaryNote, diaryKeys, diaryNoteQuery } from "../api"

/** `/dashboard/diary/[id]`: the note, who has seen it, and replies. */
export function DiaryDetail({ id }: { id: string }) {
  const t = useTranslations("diary")
  const f = useSchoolFormat()
  const router = useRouter()
  const queryClient = useQueryClient()
  const note = useQuery(diaryNoteQuery(id))
  const remove = useMutation({
    mutationFn: () => deleteDiaryNote(id),
    onSuccess: async () => {
      toast.add({ title: t("deleted"), type: "success" })
      await queryClient.invalidateQueries({ queryKey: diaryKeys.all })
      router.replace("/dashboard/diary")
    },
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })
  if (note.isPending) return <Skeleton className="h-96 rounded-xl" />
  if (note.isError) return null
  const d = note.data
  const seen = d.roster.filter((r) => r.seenAt).length
  const replies = d.roster.filter((r) => r.reply)

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-col gap-2">
          <div className="flex flex-wrap items-start gap-2">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-lg font-semibold">{d.title}</span>
              <span className="text-xs text-muted-foreground">
                {d.className} {d.sectionName} · {f.date(d.entryDate)}
                {d.authorName && ` · ${d.authorName}`}
              </span>
            </span>
            <Badge variant="outline">{t(`categories.${d.category}`)}</Badge>
            {seen === 0 && (
              <Can permission="homework:manage">
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={remove.isPending}
                  onClick={() => {
                    if (window.confirm(t("deleteConfirm"))) remove.mutate()
                  }}
                >
                  <Trash2Icon data-icon="inline-start" />
                  {t("delete")}
                </Button>
              </Can>
            )}
          </div>
          <p className="text-sm whitespace-pre-line">{d.body}</p>
          {d.fileLinks.length > 0 && (
            <div className="flex flex-wrap gap-3 text-sm">
              {d.fileLinks.map((file) => (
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
        </CardContent>
      </Card>

      {replies.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">
            {t("repliesHeading", { n: replies.length })}
          </h2>
          <ul className="flex flex-col gap-2">
            {replies.map((r) => (
              <li
                key={r.studentId}
                className="rounded-xl border bg-card px-4 py-3"
              >
                <p className="text-sm whitespace-pre-line">{r.reply}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {r.signerName} · {t("aboutStudent", { name: r.name })}
                  {r.repliedAt && ` · ${f.dateTime(r.repliedAt)}`}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium text-muted-foreground">
          {d.needsSignature
            ? t("seenCount", { seen, total: d.roster.length })
            : t("sentTo", { n: d.roster.length })}
        </h2>
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b text-xs text-muted-foreground">
              <tr>
                <th className="px-4 py-2 text-start">{t("roll")}</th>
                <th className="px-4 py-2 text-start">{t("student")}</th>
                <th className="px-4 py-2 text-start">{t("seenColumn")}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {d.roster.map((r) => (
                <tr key={r.studentId}>
                  <td className="px-4 py-2 tabular-nums">{r.rollNo ?? "—"}</td>
                  <td className="px-4 py-2">{r.name}</td>
                  <td className="px-4 py-2">
                    {r.seenAt ? (
                      <span>
                        <Badge variant="secondary">{t("seen")}</Badge>
                        <span className="ms-2 text-xs text-muted-foreground">
                          {r.signerName} · {f.dateTime(r.seenAt)}
                        </span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">
                        {t("notSeen")}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
