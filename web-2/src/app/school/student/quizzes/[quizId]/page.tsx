import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { notFound } from "next/navigation"
import { Suspense } from "react"

import { ChildQuiz } from "~/features/portal/components/child-quizzes"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("portal.quizzes")
  return { title: t("heading") }
}

/** `/student/quizzes/[quizId]`: take a quiz or see its result. */
export default async function Page({
  params,
}: {
  params: Promise<{ quizId: string }>
}) {
  const { quizId } = await params
  if (!UUID.test(quizId)) notFound()
  return (
    <Suspense>
      <ChildQuiz quizId={quizId} />
    </Suspense>
  )
}
