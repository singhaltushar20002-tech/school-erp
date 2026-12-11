import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { QuizBuilder } from "~/features/quizzes/components/quiz-builder"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("quizzes")
  return { title: t("newTitle") }
}

/** `/dashboard/quizzes/new`: write a quiz or test. */
export default async function Page() {
  const t = await getTranslations("quizzes")
  return (
    <>
      <PageHeader title={t("newTitle")} description={t("newHint")} />
      <QuizBuilder />
    </>
  )
}
