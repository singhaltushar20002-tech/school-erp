import {
  BellIcon,
  BookOpenCheckIcon,
  CalendarCheckIcon,
  NotebookPenIcon,
  HouseIcon,
  ReceiptTextIcon,
  TrophyIcon,
  UtensilsIcon,
  type LucideIcon,
} from "lucide-react"

import type messages from "../../../messages/en.json"

export type PortalNavLabel = keyof (typeof messages)["portal"]["nav"]

export interface PortalNavItem {
  id: PortalNavLabel
  href: string
  icon: LucideIcon
}

/**
 * The portal's sections (bottom navigation on phones, tabs above).
 */
export const PORTAL_NAV: PortalNavItem[] = [
  { id: "home", href: "/student", icon: HouseIcon },
  { id: "attendance", href: "/student/attendance", icon: CalendarCheckIcon },
  { id: "homework", href: "/student/homework", icon: BookOpenCheckIcon },
  { id: "diary", href: "/student/diary", icon: NotebookPenIcon },
  { id: "results", href: "/student/results", icon: TrophyIcon },
  { id: "fees", href: "/student/fees", icon: ReceiptTextIcon },
  { id: "canteen", href: "/student/canteen", icon: UtensilsIcon },
  { id: "notices", href: "/student/notices", icon: BellIcon },
]

/** Pages without a tab of their own, shown under another tab. */
const UNDER: Record<string, string> = {
  "/student/quizzes": "/student/homework",
  "/student/olympiads": "/student/homework",
}

/** The nav item a path belongs to (Home only for `/student` itself). */
export const activePortalItem = (path: string) => {
  const pathname =
    Object.entries(UNDER).find(
      ([prefix]) => path === prefix || path.startsWith(`${prefix}/`)
    )?.[1] ?? path
  return activePortalItemOf(pathname)
}

const activePortalItemOf = (pathname: string) =>
  PORTAL_NAV.find((item) =>
    item.href === "/student"
      ? pathname === "/student"
      : pathname === item.href || pathname.startsWith(`${item.href}/`)
  ) ?? null

/** `href` with the selected child kept (`?child=`). */
export const withChild = (href: string, childId: string | null) =>
  childId ? `${href}?child=${encodeURIComponent(childId)}` : href
