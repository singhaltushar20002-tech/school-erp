import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { PageHeader } from "~/components/layouts/page-header"
import { CanteenWallets } from "~/features/canteen/components/canteen-wallets"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("canteenWallets") }
}

/** `/dashboard/canteen/wallets: balances, top-ups, refunds, limits.` */
export default async function Page() {
  const t = await getTranslations("canteen.wallets")
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      <CanteenWallets />
    </>
  )
}
