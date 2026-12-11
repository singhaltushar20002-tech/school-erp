import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { StudyMaterials } from "~/features/homework/components/study-materials"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("studyMaterials") }
}

/** `/dashboard/study-materials`: worksheets, assignments, tests and notes. */
export default async function Page() {
  const t = await getTranslations("studyMaterials")
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <StudyMaterials />
    </>
  )
}
