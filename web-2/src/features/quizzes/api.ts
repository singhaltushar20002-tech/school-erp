import { queryOptions } from "@tanstack/react-query"

import { apiFetch } from "~/lib/api/client"

export type QuizKind = "quiz" | "test"
export type QuestionType =
  "single" | "multiple" | "true_false" | "number" | "short"
export type ShowAnswers = "after_submit" | "after_close" | "never"
export type AttemptStatus = "in_progress" | "submitted" | "graded"

export const QUESTION_TYPES: QuestionType[] = [
  "single",
  "multiple",
  "true_false",
  "number",
  "short",
]

export interface QuestionOption {
  id: string
  text: string
}

export interface AnswerKey {
  optionIds?: string[]
  truth?: boolean
  value?: number
  tolerance?: number
  accepted?: string[]
}

export type GivenAnswer = string[] | boolean | number | string

export interface Question {
  id?: string
  type: QuestionType
  text: string
  options: QuestionOption[]
  answerKey: AnswerKey
  marks: number
  explanation?: string | null
}

export interface QuizSummary {
  id: string
  kind: QuizKind
  title: string
  status: "draft" | "published"
  classSubjectId: string
  subjectName: string
  className: string
  sectionIds: string[]
  opensAt: string
  closesAt: string
  timeLimitMinutes: number | null
  totalMarks: number
  attempted: number | null
}

export interface QuizFull extends QuizSummary {
  instructions: string | null
  shuffleQuestions: boolean
  showAnswers: ShowAnswers
  questions: Question[]
}

export interface QuizDraft {
  classSubjectId: string
  sectionIds: string[]
  kind: QuizKind
  title: string
  instructions?: string
  opensAt: string
  closesAt: string
  timeLimitMinutes?: number | null
  shuffleQuestions?: boolean
  showAnswers?: ShowAnswers
  questions: Omit<Question, "id">[]
}

export interface QuizResults {
  quiz: QuizSummary
  roster: {
    enrollmentId: string
    rollNo: string | null
    name: string
    sectionName: string
    attemptId: string | null
    status: AttemptStatus | null
    score: number | null
    waiting: number
    submittedAt: string | null
  }[]
}

export interface AttemptReview {
  id: string
  status: AttemptStatus
  score: number
  totalMarks: number
  submittedAt: string | null
  questions: (Question & {
    id: string
    given: GivenAnswer | null
    awarded: number | null
  })[]
}

export const quizKeys = {
  all: ["quizzes"] as const,
  list: ["quizzes", "list"] as const,
  one: (id: string) => ["quizzes", id] as const,
  results: (id: string) => ["quizzes", id, "results"] as const,
  attempt: (id: string) => ["quizzes", "attempts", id] as const,
}

export const quizListQuery = () =>
  queryOptions({
    queryKey: quizKeys.list,
    queryFn: ({ signal }) => apiFetch<QuizSummary[]>("/quizzes", { signal }),
  })

export const quizQuery = (id: string) =>
  queryOptions({
    queryKey: quizKeys.one(id),
    queryFn: ({ signal }) => apiFetch<QuizFull>(`/quizzes/${id}`, { signal }),
  })

export const quizResultsQuery = (id: string) =>
  queryOptions({
    queryKey: quizKeys.results(id),
    queryFn: ({ signal }) =>
      apiFetch<QuizResults>(`/quizzes/${id}/results`, { signal }),
  })

export const attemptQuery = (id: string) =>
  queryOptions({
    queryKey: quizKeys.attempt(id),
    queryFn: ({ signal }) =>
      apiFetch<AttemptReview>(`/quizzes/attempts/${id}`, { signal }),
  })

export const createQuiz = (body: QuizDraft) =>
  apiFetch<QuizFull>("/quizzes", { method: "POST", body })

export const updateQuiz = (id: string, body: QuizDraft) =>
  apiFetch<QuizFull>(`/quizzes/${id}`, { method: "PUT", body })

export const publishQuiz = (id: string) =>
  apiFetch<QuizFull>(`/quizzes/${id}/publish`, { method: "POST" })

export const deleteQuiz = (id: string) =>
  apiFetch<void>(`/quizzes/${id}`, { method: "DELETE" })

export const gradeAttempt = (id: string, marks: Record<string, number>) =>
  apiFetch<AttemptReview>(`/quizzes/attempts/${id}/marks`, {
    method: "PUT",
    body: { marks },
  })

/** The Excel template as the BFF serves it. */
export const QUIZ_TEMPLATE_URL = "/api/quizzes/template"

export const importQuestions = (file: File) => {
  const form = new FormData()
  form.append("file", file)
  return apiFetch<{
    questions: Omit<Question, "id">[]
    errors: { row: number; column: string; message: string }[]
  }>("/quizzes/import", { method: "POST", body: form })
}

/** An answer shown as text (choice letters, true/false, the number). */
export function answerText(
  q: Pick<Question, "type" | "options">,
  given: GivenAnswer | null | undefined,
  yes: string,
  no: string
): string {
  if (given === null || given === undefined || given === "") return "—"
  if (Array.isArray(given)) {
    return given
      .map((id) => q.options.find((o) => o.id === id)?.text ?? id)
      .join(", ")
  }
  if (typeof given === "boolean") return given ? yes : no
  return String(given)
}

/** The right answer as text. */
export function keyText(
  q: Pick<Question, "type" | "options" | "answerKey">,
  yes: string,
  no: string
): string {
  const k = q.answerKey
  switch (q.type) {
    case "single":
    case "multiple":
      return answerText(q, k.optionIds ?? [], yes, no)
    case "true_false":
      return k.truth ? yes : no
    case "number":
      return k.tolerance ? `${k.value} ± ${k.tolerance}` : String(k.value)
    case "short":
      return (k.accepted ?? []).join(" / ")
  }
}
