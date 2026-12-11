"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  CheckIcon,
  ClipboardCheckIcon,
  ClockIcon,
  TimerIcon,
  XIcon,
} from "lucide-react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"

import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Card, CardContent } from "~/components/ui/card"
import { Checkbox } from "~/components/ui/checkbox"
import { Input } from "~/components/ui/input"
import { Skeleton } from "~/components/ui/skeleton"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { cn } from "~/lib/utils"

import {
  childQuizPaperQuery,
  childQuizResultQuery,
  childQuizzesQuery,
  saveQuizAnswers,
  startQuiz,
  submitQuiz,
  type PortalAnswer,
  type PortalChild,
  type PortalQuiz,
  type PortalQuizPaper,
  type PortalQuizQuestion,
  type PortalQuizResult,
} from "../api"
import { withChild } from "../portal-nav"
import { ChildGate, PageFailed } from "./child-gate"

const quizHref = (studentId: string, quizId: string) =>
  withChild(`/student/quizzes/${quizId}`, studentId)

/** The child's quizzes and tests, on the Homework page. */
export function ChildQuizzes({ studentId }: { studentId: string }) {
  const t = useTranslations("portal.quizzes")
  const f = useSchoolFormat()
  const list = useQuery(childQuizzesQuery(studentId))
  const rows = list.data ?? []
  if (list.isPending || rows.length === 0) return null
  // What can be done now first, then upcoming, then the rest.
  const rank = (q: PortalQuiz) =>
    ({ in_progress: 0, open: 1, upcoming: 2 })[q.state as string] ?? 3
  const sorted = [...rows].sort((a, b) => rank(a) - rank(b))

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-medium text-muted-foreground">
        {t("heading")}
      </h2>
      <ul className="flex flex-col gap-2">
        {sorted.map((q) => (
          <li key={q.id}>
            <Card size="sm">
              <CardContent className="flex flex-wrap items-center gap-3">
                <ClipboardCheckIcon className="size-5 text-muted-foreground" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-xs font-medium text-primary">
                    {q.subjectName} · {t(`kinds.${q.kind}`)}
                  </span>
                  <span className="font-medium">{q.title}</span>
                  <span className="text-xs text-muted-foreground">
                    {q.state === "upcoming"
                      ? t("opens", { when: f.dateTime(q.opensAt) })
                      : t("closes", { when: f.dateTime(q.closesAt) })}
                    {" · "}
                    {t("marks", { n: q.totalMarks })}
                    {q.timeLimitMinutes &&
                      ` · ${t("minutes", { n: q.timeLimitMinutes })}`}
                  </span>
                </span>
                <StateAction studentId={studentId} quiz={q} />
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  )
}

function StateAction({
  studentId,
  quiz: q,
}: {
  studentId: string
  quiz: PortalQuiz
}) {
  const t = useTranslations("portal.quizzes")
  const link = (label: string, variant: "default" | "outline") => (
    <Button
      size="sm"
      variant={variant}
      render={<Link href={quizHref(studentId, q.id)} />}
      nativeButton={false}
    >
      {label}
    </Button>
  )
  switch (q.state) {
    case "open":
      return link(t("take"), "default")
    case "in_progress":
      return link(t("continue"), "default")
    case "graded":
      return (
        <>
          <Badge>
            {t("scored", { score: q.score ?? 0, total: q.totalMarks })}
          </Badge>
          {link(t("seeResult"), "outline")}
        </>
      )
    case "submitted":
      return (
        <>
          <Badge variant="secondary">{t("beingMarked")}</Badge>
          {link(t("seeResult"), "outline")}
        </>
      )
    case "missed":
      return <Badge variant="destructive">{t("missed")}</Badge>
    default:
      return <Badge variant="outline">{t("upcoming")}</Badge>
  }
}

/** `/student/quizzes/[quizId]`: start, take, or see the result. */
export function ChildQuiz({ quizId }: { quizId: string }) {
  const t = useTranslations("portal.quizzes")
  return (
    <ChildGate title={(name) => t("pageTitle", { name })}>
      {(child) => (
        <QuizBody key={child.studentId} child={child} quizId={quizId} />
      )}
    </ChildGate>
  )
}

function QuizBody({ child, quizId }: { child: PortalChild; quizId: string }) {
  const t = useTranslations("portal.quizzes")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const list = useQuery(childQuizzesQuery(child.studentId))
  const start = useMutation({
    mutationFn: () => startQuiz(child.studentId, quizId),
    onSuccess: async (paper) => {
      queryClient.setQueryData(
        childQuizPaperQuery(child.studentId, quizId).queryKey,
        paper
      )
      await queryClient.invalidateQueries({
        queryKey: childQuizzesQuery(child.studentId).queryKey,
      })
    },
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })

  if (list.isPending) return <Skeleton className="h-64 rounded-xl" />
  if (list.isError) return <PageFailed retry={list.refetch} />
  const quiz = list.data.find((q) => q.id === quizId)
  if (!quiz)
    return <p className="text-sm text-muted-foreground">{t("notFound")}</p>

  if (quiz.state === "in_progress")
    return <Paper studentId={child.studentId} quiz={quiz} />
  if (quiz.state === "submitted" || quiz.state === "graded")
    return <Result studentId={child.studentId} quizId={quizId} />

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <span className="text-xs font-medium text-primary">
          {quiz.subjectName} · {t(`kinds.${quiz.kind}`)}
        </span>
        <h2 className="text-lg font-semibold">{quiz.title}</h2>
        <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
          <li>{t("marks", { n: quiz.totalMarks })}</li>
          <li>
            {quiz.timeLimitMinutes
              ? t("timeLimitNote", { n: quiz.timeLimitMinutes })
              : t("noLimitNote")}
          </li>
          <li>{t("closes", { when: f.dateTime(quiz.closesAt) })}</li>
        </ul>
        {quiz.state === "open" ? (
          <>
            <p className="text-sm">{t("oneGo")}</p>
            <Button
              className="self-start"
              disabled={start.isPending}
              onClick={() => start.mutate()}
            >
              {t("start")}
            </Button>
          </>
        ) : (
          <Badge
            variant={quiz.state === "missed" ? "destructive" : "outline"}
            className="self-start"
          >
            {quiz.state === "missed"
              ? t("missed")
              : t("opens", { when: f.dateTime(quiz.opensAt) })}
          </Badge>
        )}
      </CardContent>
    </Card>
  )
}

function Paper({ studentId, quiz }: { studentId: string; quiz: PortalQuiz }) {
  const paper = useQuery(childQuizPaperQuery(studentId, quiz.id))
  if (paper.isPending) return <Skeleton className="h-96 rounded-xl" />
  if (paper.isError) return <PageFailed retry={paper.refetch} />
  return (
    <PaperForm
      key={paper.data.attemptId}
      studentId={studentId}
      paper={paper.data}
    />
  )
}

function PaperForm({
  studentId,
  paper,
}: {
  studentId: string
  paper: PortalQuizPaper
}) {
  const t = useTranslations("portal.quizzes")
  const queryClient = useQueryClient()
  const [answers, setAnswers] = useState<Record<string, PortalAnswer | null>>(
    paper.answers
  )
  const [dirty, setDirty] = useState(false)
  const [skew] = useState(
    () => new Date(paper.serverNow).getTime() - Date.now()
  )
  const [now, setNow] = useState(() => Date.now())
  const submitted = useRef(false)
  const deadline = new Date(paper.deadlineAt).getTime()
  const left = Math.max(0, deadline - (now + skew))

  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: ["portal", "children", studentId, "quizzes"],
    })

  const save = useMutation({
    mutationFn: (a: Record<string, PortalAnswer | null>) =>
      saveQuizAnswers(studentId, paper.attemptId, a),
    onSuccess: () => setDirty(false),
    onError: async (error) => {
      if (isApiError(error) && error.code === "QUIZ_TIME_UP") {
        toast.add({ title: error.message, type: "info" })
        await refresh()
      }
    },
  })
  const submit = useMutation({
    mutationFn: () => submitQuiz(studentId, paper.attemptId, answers),
    onSuccess: async () => {
      toast.add({ title: t("submittedToast"), type: "success" })
      await refresh()
    },
    onError: async (error) => {
      submitted.current = false
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      })
      if (isApiError(error) && error.code === "QUIZ_SUBMITTED") await refresh()
    },
  })

  // Saves a moment after the last change.
  useEffect(() => {
    if (!dirty) return
    const timer = setTimeout(() => save.mutate(answers), 1500)
    return () => clearTimeout(timer)
  }, [answers, dirty]) // eslint-disable-line react-hooks/exhaustive-deps

  // The clock; hands it in at time-up.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (left === 0 && !submitted.current) {
      submitted.current = true
      submit.mutate()
    }
  }, [left]) // eslint-disable-line react-hooks/exhaustive-deps

  // null clears an answer (the server drops it too).
  const set = (id: string, value: PortalAnswer | null) => {
    setAnswers((a) => ({ ...a, [id]: value }))
    setDirty(true)
  }
  const answered = paper.questions.filter((q) => {
    const v = answers[q.id]
    return (
      v !== undefined &&
      v !== null &&
      v !== "" &&
      !(Array.isArray(v) && !v.length)
    )
  }).length
  const mins = Math.floor(left / 60_000)
  const secs = Math.floor((left % 60_000) / 1000)
  const untimed = left > 24 * 3_600_000

  return (
    <div className="flex flex-col gap-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 rounded-xl border bg-card/95 px-4 py-2 backdrop-blur">
        <span className="min-w-0 flex-1 font-semibold">{paper.title}</span>
        <span className="text-sm text-muted-foreground">
          {t("answered", { n: answered, total: paper.questions.length })}
        </span>
        {!untimed && (
          <Badge
            variant={left < 60_000 ? "destructive" : "outline"}
            className="tabular-nums"
            aria-live="polite"
          >
            <TimerIcon data-icon="inline-start" />
            {mins}:{String(secs).padStart(2, "0")}
          </Badge>
        )}
        <span className="text-xs text-muted-foreground">
          {save.isPending ? t("saving") : dirty ? "" : t("saved")}
        </span>
      </div>
      {paper.instructions && (
        <p className="text-sm whitespace-pre-line text-muted-foreground">
          {paper.instructions}
        </p>
      )}
      <ol className="flex flex-col gap-3">
        {paper.questions.map((q, i) => (
          <li key={q.id}>
            <Card size="sm">
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-start gap-2">
                  <span className="font-medium whitespace-pre-line">
                    {i + 1}. {q.text}
                  </span>
                  <span className="ms-auto shrink-0 text-xs text-muted-foreground">
                    {t("marks", { n: q.marks })}
                  </span>
                </div>
                <AnswerInput
                  question={q}
                  value={answers[q.id]}
                  onChange={(v) => set(q.id, v)}
                />
              </CardContent>
            </Card>
          </li>
        ))}
      </ol>
      <Button
        className="self-end"
        disabled={submit.isPending}
        onClick={() => {
          const missing = paper.questions.length - answered
          if (
            missing > 0 &&
            !window.confirm(t("confirmMissing", { n: missing }))
          )
            return
          submitted.current = true
          submit.mutate()
        }}
      >
        {submit.isPending ? t("submitting") : t("submit")}
      </Button>
    </div>
  )
}

function AnswerInput({
  question: q,
  value,
  onChange,
}: {
  question: PortalQuizQuestion
  value: PortalAnswer | null | undefined
  onChange: (v: PortalAnswer | null) => void
}) {
  const t = useTranslations("portal.quizzes")
  const picked = new Set(Array.isArray(value) ? value : [])
  const choice = (
    selected: boolean,
    label: React.ReactNode,
    onClick: () => void,
    key: string,
    round: boolean
  ) => (
    <button
      key={key}
      type="button"
      role={round ? "radio" : "checkbox"}
      aria-checked={selected}
      onClick={onClick}
      className={cn(
        "flex items-center gap-3 rounded-lg border px-3 py-2 text-start text-sm transition-colors",
        selected ? "border-primary bg-primary/10" : "hover:bg-muted"
      )}
    >
      {label}
    </button>
  )

  switch (q.type) {
    case "single":
      return (
        <div role="radiogroup" className="flex flex-col gap-2">
          {q.options.map((o) =>
            choice(
              picked.has(o.id),
              <>
                <span className="font-medium">{o.id}</span> {o.text}
              </>,
              () => onChange([o.id]),
              o.id,
              true
            )
          )}
        </div>
      )
    case "multiple":
      return (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted-foreground">{t("pickAll")}</p>
          {q.options.map((o) => (
            <label
              key={o.id}
              className={cn(
                "flex items-center gap-3 rounded-lg border px-3 py-2 text-sm",
                picked.has(o.id) && "border-primary bg-primary/10"
              )}
            >
              <Checkbox
                checked={picked.has(o.id)}
                onCheckedChange={(on) => {
                  const next = new Set(picked)
                  if (on) next.add(o.id)
                  else next.delete(o.id)
                  onChange([...next])
                }}
              />
              <span className="font-medium">{o.id}</span> {o.text}
            </label>
          ))}
        </div>
      )
    case "true_false":
      return (
        <div role="radiogroup" className="flex gap-2">
          {[true, false].map((v) =>
            choice(
              value === v,
              v ? t("true") : t("false"),
              () => onChange(v),
              String(v),
              true
            )
          )}
        </div>
      )
    case "number":
      return (
        <Input
          type="number"
          step="any"
          inputMode="decimal"
          aria-label={t("yourAnswer")}
          className="max-w-48"
          value={typeof value === "number" ? value : ""}
          onChange={(e) => {
            const n = e.target.valueAsNumber
            if (e.target.value === "") onChange(null)
            else if (Number.isFinite(n)) onChange(n)
          }}
        />
      )
    case "short":
      return (
        <Textarea
          aria-label={t("yourAnswer")}
          rows={2}
          maxLength={2000}
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
        />
      )
  }
}

function Result({ studentId, quizId }: { studentId: string; quizId: string }) {
  const t = useTranslations("portal.quizzes")
  const f = useSchoolFormat()
  const result = useQuery(childQuizResultQuery(studentId, quizId))
  if (result.isPending) return <Skeleton className="h-96 rounded-xl" />
  if (result.isError) return <PageFailed retry={result.refetch} />
  const r = result.data
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-lg font-semibold">{r.title}</span>
            {r.submittedAt && (
              <span className="text-xs text-muted-foreground">
                {t("submittedOn", { when: f.dateTime(r.submittedAt) })}
              </span>
            )}
          </span>
          {r.score === null ? (
            <Badge variant="secondary">
              <ClockIcon data-icon="inline-start" />
              {t("beingMarked")}
            </Badge>
          ) : (
            <span className="text-2xl font-semibold tabular-nums">
              {r.score}
              <span className="text-base text-muted-foreground">
                /{r.totalMarks}
              </span>
            </span>
          )}
        </CardContent>
      </Card>
      {!r.answersShown && (
        <p className="text-sm text-muted-foreground">{t("answersLater")}</p>
      )}
      <ol className="flex flex-col gap-3">
        {r.questions.map((q, i) => (
          <li key={q.id}>
            <ResultQuestion n={i + 1} q={q} />
          </li>
        ))}
      </ol>
      <Button
        variant="outline"
        className="self-start"
        render={<Link href={withChild("/student/homework", studentId)} />}
        nativeButton={false}
      >
        {t("back")}
      </Button>
    </div>
  )
}

function ResultQuestion({
  n,
  q,
}: {
  n: number
  q: PortalQuizResult["questions"][number]
}) {
  const t = useTranslations("portal.quizzes")
  const yes = t("true")
  const no = t("false")
  const show = (v: PortalAnswer | null | undefined) => {
    if (v === null || v === undefined || v === "") return t("blank")
    if (Array.isArray(v))
      return v.length
        ? v
            .map((id) => q.options.find((o) => o.id === id)?.text ?? id)
            .join(", ")
        : t("blank")
    if (typeof v === "boolean") return v ? yes : no
    return String(v)
  }
  const key = q.answerKey
  const right =
    key === null
      ? null
      : q.type === "single" || q.type === "multiple"
        ? show(key.optionIds ?? [])
        : q.type === "true_false"
          ? key.truth
            ? yes
            : no
          : q.type === "number"
            ? String(key.value)
            : (key.accepted ?? []).join(" / ") || null
  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-1.5">
        <div className="flex items-start gap-2">
          <span className="font-medium whitespace-pre-line">
            {n}. {q.text}
          </span>
          <span className="ms-auto shrink-0 text-sm tabular-nums">
            {q.awarded === null ? "—" : q.awarded}/{q.marks}
          </span>
        </div>
        <p className="flex items-center gap-1 text-sm">
          {q.awarded !== null &&
            (q.awarded === q.marks ? (
              <CheckIcon className="size-4 text-green-600" />
            ) : (
              <XIcon className="size-4 text-destructive" />
            ))}
          <span className="text-muted-foreground">{t("yourAnswer")}:</span>
          <span className="whitespace-pre-line">{show(q.given)}</span>
        </p>
        {right && (
          <p className="text-sm text-muted-foreground">
            {t("rightAnswer")}: {right}
          </p>
        )}
        {q.explanation && (
          <p className="text-xs text-muted-foreground">{q.explanation}</p>
        )}
      </CardContent>
    </Card>
  )
}
