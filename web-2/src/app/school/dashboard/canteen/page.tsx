import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { CanteenCounter } from "~/features/canteen/components/canteen-counter"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("canteenCounter") }
}

/** `/dashboard/canteen: the counter.` */
export default async function Page() {
  const t = await getTranslations("canteen.counter")
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <CanteenCounter />
    </>
  )
}
