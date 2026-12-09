import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"

import { CollectionDetail } from "~/features/fees/components/collection-detail"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("nav.labels")
  return { title: t("events") }
}

/** `/dashboard/fees/events/:id`: one trip, event or activity. */
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  return <CollectionDetail id={id} />
}
