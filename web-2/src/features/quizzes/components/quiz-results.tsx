"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CheckIcon, Trash2Icon, XIcon } from "lucide-react"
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
import { Input } from "~/components/ui/input"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { Can } from "~/features/access/can"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"

import {
  answerText,
  attemptQuery,
  deleteQuiz,
  gradeAttempt,
  keyText,
  quizKeys,
  quizQuery,
  quizResultsQuery,
} from "../api"
import { QuizBuilder } from "./quiz-builder"
import { quizPhase } from "./quiz-list"

/** `/dashboard/quizzes/[id]`: a draft opens in the builder, else results. */
export function QuizPage({ id }: { id: string }) {
  const quiz = useQuery(quizQuery(id))
  if (quiz.isPending) return <Skeleton className="h-96 rounded-xl" />
  if (quiz.isError) return null
  if (quiz.data.status === "draft")
    return (
      <div className="flex flex-col gap-4">
        <DeleteButton id={id} />
        <QuizBuilder key={quiz.data.id} quiz={quiz.data} />
      </div>
    )
  return <QuizResults id={id} />
}

function DeleteButton({ id }: { id: string }) {
  const t = useTranslations("quizzes")
  const router = useRouter()
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => deleteQuiz(id),
    onSuccess: async () => {
      toast.add({ title: t("deleted"), type: "success" })
      await queryClient.invalidateQueries({ queryKey: quizKeys.all })
      router.replace("/dashboard/quizzes")
    },
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })
  return (
    <Can permission="homework:manage">
      <Button
        variant="destructive"
        size="sm"
        className="self-end"
        disabled={remove.isPending}
        onClick={() => {
          if (window.confirm(t("deleteConfirm"))) remove.mutate()
        }}
      >
        <Trash2Icon data-icon="inline-start" />
        {t("delete")}
      </Button>
    </Can>
  )
}

function QuizResults({ id }: { id: string }) {
  const t = useTranslations("quizzes")
  const f = useSchoolFormat()
  const results = useQuery(quizResultsQuery(id))
  const [marking, setMarking] = useState<string | null>(null)
  if (results.isPending) return <Skeleton className="h-96 rounded-xl" />
  if (results.isError) return null
  const { quiz, roster } = results.data
  const done = roster.filter(
    (r) => r.status !== null && r.status !== "in_progress"
  )
  // Only fully marked attempts count towards the average.
  const marked = roster.filter((r) => r.status === "graded")
  const average = marked.length
    ? marked.reduce((n, r) => n + (r.score ?? 0), 0) / marked.length
    : null
  const phase = quizPhase(quiz)

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-lg font-semibold">{quiz.title}</span>
            <span className="text-sm text-muted-foreground">
              {t(`kinds.${quiz.kind}`)} · {quiz.subjectName} · {quiz.className}{" "}
              · {f.dateTime(quiz.opensAt)} – {f.dateTime(quiz.closesAt)}
              {quiz.timeLimitMinutes &&
                ` · ${t("minutes", { n: quiz.timeLimitMinutes })}`}
            </span>
          </span>
          <Stat
            label={t("attemptedLabel")}
            value={`${done.length}/${roster.length}`}
          />
          <Stat
            label={t("average")}
            value={
              average === null
                ? "—"
                : `${f.number(Math.round(average * 10) / 10)}/${quiz.totalMarks}`
            }
          />
          <Badge variant={phase === "open" ? "default" : "outline"}>
            {t(`phases.${phase}`)}
          </Badge>
        </CardContent>
      </Card>
      {phase !== "closed" && done.length === 0 && <DeleteButton id={id} />}
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b text-start text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2 text-start">{t("roll")}</th>
              <th className="px-4 py-2 text-start">{t("student")}</th>
              <th className="px-4 py-2 text-start">{t("status")}</th>
              <th className="px-4 py-2 text-end">{t("score")}</th>
              <th className="px-4 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {roster.map((r) => (
              <tr key={r.enrollmentId}>
                <td className="px-4 py-2 tabular-nums">{r.rollNo ?? "—"}</td>
                <td className="px-4 py-2">
                  {r.name}
                  <span className="ms-1 text-xs text-muted-foreground">
                    {r.sectionName}
                  </span>
                </td>
                <td className="px-4 py-2">
                  {r.status === null ? (
                    <span className="text-muted-foreground">
                      {t("notTaken")}
                    </span>
                  ) : r.status === "submitted" ? (
                    <Badge variant="secondary">
                      {t("toMark", { n: r.waiting })}
                    </Badge>
                  ) : (
                    <Badge variant="outline">{t(`attempt.${r.status}`)}</Badge>
                  )}
                </td>
                <td className="px-4 py-2 text-end tabular-nums">
                  {r.score === null ? "—" : `${r.score}/${quiz.totalMarks}`}
                </td>
                <td className="px-4 py-2 text-end">
                  {r.attemptId && r.status !== "in_progress" && (
                    <Button
                      size="sm"
                      variant={r.status === "submitted" ? "default" : "ghost"}
                      onClick={() => setMarking(r.attemptId)}
                    >
                      {r.status === "submitted" ? t("mark") : t("view")}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {marking && (
        <MarkDialog
          quizId={id}
          attemptId={marking}
          name={roster.find((r) => r.attemptId === marking)?.name ?? ""}
          onClose={() => setMarking(null)}
        />
      )}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span className="flex flex-col">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-lg font-semibold tabular-nums">{value}</span>
    </span>
  )
}

function MarkDialog({
  quizId,
  attemptId,
  name,
  onClose,
}: {
  quizId: string
  attemptId: string
  name: string
  onClose: () => void
}) {
  const t = useTranslations("quizzes")
  const queryClient = useQueryClient()
  const attempt = useQuery(attemptQuery(attemptId))
  const [marks, setMarks] = useState<Record<string, string>>({})
  const save = useMutation({
    mutationFn: () =>
      gradeAttempt(
        attemptId,
        Object.fromEntries(
          Object.entries(marks)
            .filter(([, v]) => v !== "")
            .map(([k, v]) => [k, Number(v)])
        )
      ),
    onSuccess: async () => {
      toast.add({ title: t("marksSaved"), type: "success" })
      await queryClient.invalidateQueries({
        queryKey: quizKeys.results(quizId),
      })
      await queryClient.invalidateQueries({
        queryKey: quizKeys.attempt(attemptId),
      })
      onClose()
    },
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })
  const yes = t("true")
  const no = t("false")

  return (
    <Dialog open onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>
            {attempt.data
              ? t("scoreOf", {
                  score: attempt.data.score,
                  total: attempt.data.totalMarks,
                })
              : "…"}
          </DialogDescription>
        </DialogHeader>
        <ol className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto pe-1">
          {(attempt.data?.questions ?? []).map((q, i) => {
            const right = q.awarded !== null && q.awarded === q.marks
            return (
              <li
                key={q.id}
                className="flex flex-col gap-1 rounded-lg border p-3"
              >
                <div className="flex items-start gap-2">
                  <span className="text-sm font-medium">
                    {i + 1}. {q.text}
                  </span>
                  <span className="ms-auto shrink-0 text-xs text-muted-foreground">
                    {t("marksOf", { n: q.marks })}
                  </span>
                </div>
                <p className="flex items-center gap-1 text-sm">
                  {q.awarded === null ? null : right ? (
                    <CheckIcon className="size-4 text-green-600" />
                  ) : (
                    <XIcon className="size-4 text-destructive" />
                  )}
                  <span className="text-muted-foreground">{t("answer")}:</span>{" "}
                  <span className="whitespace-pre-line">
                    {answerText(q, q.given, yes, no)}
                  </span>
                </p>
                {(q.type !== "short" ||
                  (q.answerKey.accepted ?? []).length > 0) && (
                  <p className="text-xs text-muted-foreground">
                    {t("rightAnswer")}: {keyText(q, yes, no)}
                  </p>
                )}
                <Can permission="homework:manage">
                  <label className="flex items-center gap-2 self-end text-xs">
                    {t("awarded")}
                    <Input
                      type="number"
                      min={0}
                      max={q.marks}
                      className="h-8 w-16"
                      placeholder={q.awarded === null ? "?" : undefined}
                      value={
                        marks[q.id] ??
                        (q.awarded === null ? "" : String(q.awarded))
                      }
                      onChange={(e) =>
                        setMarks((m) => ({ ...m, [q.id]: e.target.value }))
                      }
                    />
                    / {q.marks}
                  </label>
                </Can>
              </li>
            )
          })}
        </ol>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Can permission="homework:manage">
            <Button
              disabled={save.isPending || Object.keys(marks).length === 0}
              onClick={() => save.mutate()}
            >
              {t("saveMarks")}
            </Button>
          </Can>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
