import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { Suspense } from "react"

import { ChildOlympiads } from "~/features/portal/components/child-olympiads"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("portal.olympiads")
  return { title: t("pageTitle") }
}

/** `/student/olympiads` in the family portal (under Homework). */
export default function Page() {
  return (
    <Suspense>
      <ChildOlympiads />
    </Suspense>
  )
}
