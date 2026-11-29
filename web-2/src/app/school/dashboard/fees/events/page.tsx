import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { CollectionsScreen } from "~/features/fees/components/collections-screen"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("events") }
}

/** `/dashboard/fees/events`: trips, events and activities to pay for. */
export default async function Page() {
  const t = await getTranslations("fees.events")
  return (
    <>
      <PageHeader title={t("pageTitle")} description={t("pageDescription")} />
      <CollectionsScreen />
    </>
  )
}
