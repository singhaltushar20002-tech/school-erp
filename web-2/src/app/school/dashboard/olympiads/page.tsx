import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { OlympiadList } from "~/features/olympiads/components/olympiad-list"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("olympiads") }
}

/** `/dashboard/olympiads`: olympiads and competitive exams. */
export default async function Page() {
  const t = await getTranslations("olympiads")
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <OlympiadList />
    </>
  )
}
