import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { QuizList } from "~/features/quizzes/components/quiz-list"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("quizzes") }
}

/** `/dashboard/quizzes`: online quizzes and tests. */
export default async function Page() {
  const t = await getTranslations("quizzes")
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <QuizList />
    </>
  )
}
