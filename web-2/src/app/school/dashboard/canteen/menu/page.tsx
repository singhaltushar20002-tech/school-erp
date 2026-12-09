import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { CanteenMenu } from "~/features/canteen/components/canteen-wallets"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("canteenMenu") }
}

/** `/dashboard/canteen/menu: what the counter sells.` */
export default async function Page() {
  const t = await getTranslations("canteen.menu")
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <CanteenMenu />
    </>
  )
}
