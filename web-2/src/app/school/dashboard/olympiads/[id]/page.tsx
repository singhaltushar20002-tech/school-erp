import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { notFound } from "next/navigation"

import { PageHeader } from "~/components/layouts/page-header"
import { OlympiadDetailPage } from "~/features/olympiads/components/olympiad-detail"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("olympiads") }
}

/** `/dashboard/olympiads/[id]`. */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  if (!UUID.test(id)) notFound()
  const t = await getTranslations("olympiads")
  return (
    <>
      <PageHeader title={t("detailTitle")} />
      <OlympiadDetailPage id={id} />
    </>
  )
}
