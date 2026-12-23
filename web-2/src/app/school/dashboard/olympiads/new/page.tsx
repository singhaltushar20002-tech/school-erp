import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { OlympiadFormPage } from "~/features/olympiads/components/olympiad-form"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("olympiads")
  return { title: t("newTitle") }
}

/** `/dashboard/olympiads/new`. */
export default async function Page() {
  const t = await getTranslations("olympiads")
  return (
    <>
      <PageHeader title={t("newTitle")} description={t("newHint")} />
      <OlympiadFormPage />
    </>
  )
}
