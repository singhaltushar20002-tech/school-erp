import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { DiaryList } from "~/features/diary/components/diary-list"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("diary") }
}

/** `/dashboard/diary`: the school diary. */
export default async function Page() {
  const t = await getTranslations("diary")
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <DiaryList />
    </>
  )
}
