import type { Metadata } from "next"
import { getTranslations } from "next-intl/server"
import { Suspense } from "react"

import { ChildDiary } from "~/features/portal/components/child-diary"

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("portal.nav")
  return { title: t("diary") }
}

/** `/student/diary` in the family portal. */
export default function Page() {
  return (
    <Suspense>
      <ChildDiary />
    </Suspense>
  )
}
