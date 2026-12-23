"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  ArrowDownIcon,
  ArrowUpIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  PlusIcon,
  SendIcon,
  Trash2Icon,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { useRef, useState } from "react"

import { Button } from "~/components/ui/button"
import { Card, CardContent } from "~/components/ui/card"
import { Checkbox } from "~/components/ui/checkbox"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Switch } from "~/components/ui/switch"
import { Textarea } from "~/components/ui/textarea"
import { toast } from "~/components/ui/toast"
import { homeworkOptionsQuery } from "~/features/homework/api"
import { isApiError } from "~/lib/api/errors"

import {
  createQuiz,
  importQuestions,
  publishQuiz,
  QUESTION_TYPES,
  QUIZ_TEMPLATE_URL,
  quizKeys,
  updateQuiz,
  type Question,
  type QuestionType,
  type QuizDraft,
  type QuizFull,
  type QuizKind,
  type ShowAnswers,
} from "../api"

type Draft = Omit<Question, "id"> & { key: string }

const LETTERS = "ABCDEFGHIJ"
let seq = 0
const newKey = () => `q${++seq}-${Date.now()}`

/** `YYYY-MM-DDTHH:mm` in the browser's time, for datetime-local inputs. */
function localInput(iso: string | Date) {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function blank(type: QuestionType): Draft {
  const choice = type === "single" || type === "multiple"
  return {
    key: newKey(),
    type,
    text: "",
    options: choice ? ["A", "B", "C", "D"].map((id) => ({ id, text: "" })) : [],
    answerKey:
      type === "true_false"
        ? { truth: true }
        : type === "short"
          ? { accepted: [] }
          : choice
            ? { optionIds: [] }
            : {},
    marks: 1,
    explanation: "",
  }
}

/**
 * Writing a quiz or test: where it goes, when it's open, and its
 * questions (typed in or imported from Excel). Only drafts are edited;
 * publishing tells the families.
 */
export function QuizBuilder({ quiz }: { quiz?: QuizFull }) {
  const t = useTranslations("quizzes")
  const router = useRouter()
  const queryClient = useQueryClient()
  const options = useQuery(homeworkOptionsQuery())
  const [subject, setSubject] = useState(quiz?.classSubjectId ?? "")
  const [sections, setSections] = useState<Set<string>>(
    new Set(quiz?.sectionIds ?? [])
  )
  const [kind, setKind] = useState<QuizKind>(quiz?.kind ?? "quiz")
  const [title, setTitle] = useState(quiz?.title ?? "")
  const [instructions, setInstructions] = useState(quiz?.instructions ?? "")
  const [opensAt, setOpensAt] = useState(() =>
    localInput(quiz?.opensAt ?? new Date())
  )
  const [closesAt, setClosesAt] = useState(() =>
    localInput(quiz?.closesAt ?? new Date(Date.now() + 7 * 86_400_000))
  )
  const [limit, setLimit] = useState(
    quiz?.timeLimitMinutes ? String(quiz.timeLimitMinutes) : ""
  )
  const [shuffle, setShuffle] = useState(quiz?.shuffleQuestions ?? false)
  const [showAnswers, setShowAnswers] = useState<ShowAnswers>(
    quiz?.showAnswers ?? "after_close"
  )
  const [questions, setQuestions] = useState<Draft[]>(
    quiz?.questions.map((q) => ({
      type: q.type,
      text: q.text,
      options: q.options,
      answerKey: q.answerKey,
      marks: q.marks,
      key: newKey(),
      explanation: q.explanation ?? "",
    })) ?? [blank("single")]
  )
  const [addType, setAddType] = useState<QuestionType>("single")
  const fileInput = useRef<HTMLInputElement>(null)

  const all = options.data ?? []
  const subjects = new Map<string, string>()
  for (const o of all) {
    if (!subjects.has(o.classSubjectId))
      subjects.set(o.classSubjectId, `${o.className} · ${o.subjectName}`)
  }
  const sectionChoices = all.filter((o) => o.classSubjectId === subject)
  const total = questions.reduce((n, q) => n + (Number(q.marks) || 0), 0)

  const body = (): QuizDraft => ({
    classSubjectId: subject,
    sectionIds: [...sections],
    kind,
    title: title.trim(),
    instructions: instructions.trim() || undefined,
    opensAt: new Date(opensAt).toISOString(),
    closesAt: new Date(closesAt).toISOString(),
    timeLimitMinutes: limit ? Number(limit) : null,
    shuffleQuestions: shuffle,
    showAnswers,
    questions: questions.map((q) => ({
      type: q.type,
      answerKey: q.answerKey,
      marks: q.marks,
      text: q.text.trim(),
      options: q.options.filter((o) => o.text.trim()),
      explanation: q.explanation?.trim() || undefined,
    })),
  })

  const failed = (error: unknown) =>
    toast.add({
      title: t("failed"),
      description: isApiError(error) ? error.message : undefined,
      type: "error",
    })

  const save = useMutation({
    mutationFn: async (andPublish: boolean) => {
      const saved = quiz
        ? await updateQuiz(quiz.id, body())
        : await createQuiz(body())
      return andPublish ? publishQuiz(saved.id) : saved
    },
    onSuccess: async (saved, andPublish) => {
      toast.add({
        title: andPublish ? t("publishedToast") : t("savedToast"),
        type: "success",
      })
      await queryClient.invalidateQueries({ queryKey: quizKeys.all })
      if (andPublish || !quiz) router.replace(`/dashboard/quizzes/${saved.id}`)
    },
    onError: failed,
  })

  const imported = useMutation({
    mutationFn: importQuestions,
    onSuccess: (result) => {
      setQuestions((qs) => [
        ...qs.filter((q) => q.text.trim()),
        ...result.questions.map((q) => ({
          ...q,
          key: newKey(),
          explanation: q.explanation ?? "",
        })),
      ])
      toast.add({
        title: t("importedToast", { n: result.questions.length }),
        description: result.errors.length
          ? result.errors
              .slice(0, 3)
              .map((e) => `${t("row", { n: e.row })}: ${e.message}`)
              .join("\n")
          : undefined,
        type: result.errors.length ? "warning" : "success",
      })
    },
    onError: failed,
  })

  const patch = (key: string, change: Partial<Draft>) =>
    setQuestions((qs) =>
      qs.map((q) => (q.key === key ? { ...q, ...change } : q))
    )
  const move = (i: number, by: number) =>
    setQuestions((qs) => {
      const next = [...qs]
      const [q] = next.splice(i, 1)
      next.splice(i + by, 0, q)
      return next
    })

  const valid =
    subject &&
    sections.size > 0 &&
    title.trim() &&
    opensAt &&
    closesAt &&
    questions.length > 0

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qz-subject">{t("subject")}</Label>
            <NativeSelect
              id="qz-subject"
              className="w-full"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value)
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
              {[...subjects].map(([id, label]) => (
                <NativeSelectOption key={id} value={id}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qz-kind">{t("kind")}</Label>
            <NativeSelect
              id="qz-kind"
              className="w-full"
              value={kind}
              onChange={(e) => setKind(e.target.value as QuizKind)}
            >
              <NativeSelectOption value="quiz">
                {t("kinds.quiz")}
              </NativeSelectOption>
              <NativeSelectOption value="test">
                {t("kinds.test")}
              </NativeSelectOption>
            </NativeSelect>
          </div>
          {sectionChoices.length > 0 && (
            <fieldset className="flex flex-col gap-1.5 sm:col-span-2">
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
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="qz-title">{t("titleLabel")}</Label>
            <Input
              id="qz-title"
              maxLength={200}
              placeholder={t("titlePlaceholder")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="qz-instructions">{t("instructions")}</Label>
            <Textarea
              id="qz-instructions"
              rows={2}
              maxLength={4000}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qz-opens">{t("opensAt")}</Label>
            <Input
              id="qz-opens"
              type="datetime-local"
              value={opensAt}
              onChange={(e) => setOpensAt(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qz-closes">{t("closesAt")}</Label>
            <Input
              id="qz-closes"
              type="datetime-local"
              value={closesAt}
              onChange={(e) => setClosesAt(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qz-limit">{t("timeLimit")}</Label>
            <Input
              id="qz-limit"
              type="number"
              min={1}
              max={600}
              placeholder={t("noLimit")}
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="qz-show">{t("showAnswers")}</Label>
            <NativeSelect
              id="qz-show"
              className="w-full"
              value={showAnswers}
              onChange={(e) => setShowAnswers(e.target.value as ShowAnswers)}
            >
              {(["after_submit", "after_close", "never"] as const).map((v) => (
                <NativeSelectOption key={v} value={v}>
                  {t(`show.${v}`)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <Switch checked={shuffle} onCheckedChange={setShuffle} />
            {t("shuffle")}
          </label>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold">
          {t("questionsHeading", { n: questions.length })}
        </h2>
        <span className="text-sm text-muted-foreground">
          {t("marksTotal", { n: total })}
        </span>
        <span className="ms-auto flex flex-wrap gap-2">
          <a
            href={QUIZ_TEMPLATE_URL}
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
          >
            <DownloadIcon className="size-3.5" />
            {t("template")}
          </a>
          <Button
            variant="outline"
            size="sm"
            disabled={imported.isPending}
            onClick={() => fileInput.current?.click()}
          >
            <FileSpreadsheetIcon data-icon="inline-start" />
            {imported.isPending ? t("importing") : t("import")}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) imported.mutate(file)
              e.target.value = ""
            }}
          />
        </span>
      </div>

      <ol className="flex flex-col gap-3">
        {questions.map((q, i) => (
          <li key={q.key}>
            <QuestionEditor
              n={i + 1}
              question={q}
              onChange={(change) => patch(q.key, change)}
              onRemove={() =>
                setQuestions((qs) => qs.filter((x) => x.key !== q.key))
              }
              onUp={i > 0 ? () => move(i, -1) : undefined}
              onDown={i < questions.length - 1 ? () => move(i, 1) : undefined}
            />
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          aria-label={t("questionType")}
          value={addType}
          onChange={(e) => setAddType(e.target.value as QuestionType)}
        >
          {QUESTION_TYPES.map((type) => (
            <NativeSelectOption key={type} value={type}>
              {t(`types.${type}`)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Button
          variant="outline"
          onClick={() => setQuestions((qs) => [...qs, blank(addType)])}
        >
          <PlusIcon data-icon="inline-start" />
          {t("addQuestion")}
        </Button>
        <span className="ms-auto flex gap-2">
          <Button
            variant="outline"
            disabled={!valid || save.isPending}
            onClick={() => save.mutate(false)}
          >
            {t("saveDraft")}
          </Button>
          <Button
            disabled={!valid || save.isPending}
            onClick={() => save.mutate(true)}
          >
            <SendIcon data-icon="inline-start" />
            {t("publish")}
          </Button>
        </span>
      </div>
      <p className="text-xs text-muted-foreground">{t("publishHint")}</p>
    </div>
  )
}

function QuestionEditor({
  n,
  question: q,
  onChange,
  onRemove,
  onUp,
  onDown,
}: {
  n: number
  question: Draft
  onChange: (change: Partial<Draft>) => void
  onRemove: () => void
  onUp?: () => void
  onDown?: () => void
}) {
  const t = useTranslations("quizzes")
  const choice = q.type === "single" || q.type === "multiple"
  const picked = new Set(q.answerKey.optionIds ?? [])
  // Typed as text; the accepted answers are its "|"-separated parts.
  const [acceptedText, setAcceptedText] = useState(
    (q.answerKey.accepted ?? []).join(" | ")
  )

  const togglePick = (id: string) => {
    if (q.type === "single") {
      onChange({ answerKey: { optionIds: [id] } })
      return
    }
    const next = new Set(picked)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onChange({ answerKey: { optionIds: [...next] } })
  }

  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">{t("questionN", { n })}</span>
          <span className="text-xs text-muted-foreground">
            {t(`types.${q.type}`)}
          </span>
          <span className="ms-auto flex items-center gap-1">
            <Label htmlFor={`${q.key}-marks`} className="text-xs">
              {t("marks")}
            </Label>
            <Input
              id={`${q.key}-marks`}
              type="number"
              min={0}
              max={100}
              className="h-8 w-16"
              value={q.marks}
              onChange={(e) => onChange({ marks: Number(e.target.value) })}
            />
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("moveUp")}
              disabled={!onUp}
              onClick={onUp}
            >
              <ArrowUpIcon />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("moveDown")}
              disabled={!onDown}
              onClick={onDown}
            >
              <ArrowDownIcon />
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={t("removeQuestion", { n })}
              onClick={onRemove}
            >
              <Trash2Icon />
            </Button>
          </span>
        </div>
        <Textarea
          aria-label={t("questionText")}
          rows={2}
          maxLength={2000}
          placeholder={t("questionPlaceholder")}
          value={q.text}
          onChange={(e) => onChange({ text: e.target.value })}
        />

        {choice && (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-muted-foreground">
              {q.type === "single" ? t("pickOne") : t("pickAll")}
            </p>
            {q.options.map((o, i) => (
              <div key={o.id} className="flex items-center gap-2">
                <Checkbox
                  aria-label={t("correctOption", { letter: o.id })}
                  checked={picked.has(o.id)}
                  onCheckedChange={() => togglePick(o.id)}
                />
                <span className="w-4 text-sm font-medium">{o.id}</span>
                <Input
                  aria-label={t("optionN", { letter: o.id })}
                  maxLength={500}
                  value={o.text}
                  onChange={(e) =>
                    onChange({
                      options: q.options.map((x, j) =>
                        j === i ? { ...x, text: e.target.value } : x
                      ),
                    })
                  }
                />
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t("removeOption", { letter: o.id })}
                  disabled={q.options.length <= 2}
                  onClick={() =>
                    onChange({
                      options: q.options.filter((x) => x.id !== o.id),
                      answerKey: {
                        optionIds: [...picked].filter((id) => id !== o.id),
                      },
                    })
                  }
                >
                  <Trash2Icon />
                </Button>
              </div>
            ))}
            {q.options.length < 10 && (
              <Button
                size="sm"
                variant="ghost"
                className="self-start"
                onClick={() => {
                  const used = new Set(q.options.map((o) => o.id))
                  const id = [...LETTERS].find((l) => !used.has(l)) ?? "X"
                  onChange({ options: [...q.options, { id, text: "" }] })
                }}
              >
                <PlusIcon data-icon="inline-start" />
                {t("addOption")}
              </Button>
            )}
          </div>
        )}

        {q.type === "true_false" && (
          <NativeSelect
            aria-label={t("rightAnswer")}
            value={q.answerKey.truth ? "true" : "false"}
            onChange={(e) =>
              onChange({ answerKey: { truth: e.target.value === "true" } })
            }
          >
            <NativeSelectOption value="true">{t("true")}</NativeSelectOption>
            <NativeSelectOption value="false">{t("false")}</NativeSelectOption>
          </NativeSelect>
        )}

        {q.type === "number" && (
          <div className="flex flex-wrap gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${q.key}-value`}>{t("rightAnswer")}</Label>
              <Input
                id={`${q.key}-value`}
                type="number"
                step="any"
                value={q.answerKey.value ?? ""}
                onChange={(e) =>
                  onChange({
                    answerKey: {
                      ...q.answerKey,
                      value:
                        e.target.value === ""
                          ? undefined
                          : Number(e.target.value),
                    },
                  })
                }
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${q.key}-tol`}>{t("tolerance")}</Label>
              <Input
                id={`${q.key}-tol`}
                type="number"
                step="any"
                min={0}
                value={q.answerKey.tolerance ?? 0}
                onChange={(e) =>
                  onChange({
                    answerKey: {
                      ...q.answerKey,
                      tolerance: Number(e.target.value) || 0,
                    },
                  })
                }
              />
            </div>
          </div>
        )}

        {q.type === "short" && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${q.key}-accepted`}>{t("accepted")}</Label>
            <Input
              id={`${q.key}-accepted`}
              placeholder={t("acceptedPlaceholder")}
              value={acceptedText}
              onChange={(e) => {
                setAcceptedText(e.target.value)
                onChange({
                  answerKey: {
                    accepted: e.target.value
                      .split("|")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  },
                })
              }}
            />
            <p className="text-xs text-muted-foreground">{t("acceptedHint")}</p>
          </div>
        )}

        <Input
          aria-label={t("explanation")}
          maxLength={2000}
          placeholder={t("explanationPlaceholder")}
          value={q.explanation ?? ""}
          onChange={(e) => onChange({ explanation: e.target.value })}
        />
      </CardContent>
    </Card>
  )
}
