"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  MinusIcon,
  PlusIcon,
  ScanLineIcon,
  Undo2Icon,
  XIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"

import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card"
import { Input } from "~/components/ui/input"
import { Label } from "~/components/ui/label"
import { Skeleton } from "~/components/ui/skeleton"
import { toast } from "~/components/ui/toast"
import { Can } from "~/features/access/can"
import { StatGrid, StatTile } from "~/features/dashboard/components/stat-tile"
import { StudentSearch } from "~/features/fees/components/collect-fees"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { currencySymbol } from "~/lib/format"
import { randomId } from "~/lib/random-id"

import {
  canteenKeys,
  canteenTodayQuery,
  lookupWallet,
  menuQuery,
  reverseSale,
  sell,
  walletQuery,
  type CanteenItem,
} from "../api"

interface CartLine {
  key: string
  itemId?: string
  name: string
  price: number
  quantity: number
}

/**
 * `/dashboard/canteen`: scan or type the admission number (or search by
 * name), tap what the child took, charge. The wallet never goes below
 * zero or past the parent's daily limit; today's sales can be undone.
 */
export function CanteenCounter() {
  const t = useTranslations("canteen.counter")
  const f = useSchoolFormat()
  const day = useQuery(canteenTodayQuery())
  const [studentId, setStudentId] = useState<string | null>(null)

  return (
    <div className="flex flex-col gap-4">
      <StatGrid>
        <StatTile
          label={t("salesToday")}
          value={day.data ? f.moneyShort(day.data.sales) : "…"}
          hint={
            day.data
              ? t("salesCount", { n: f.number(day.data.saleCount) })
              : undefined
          }
        />
        <StatTile
          label={t("topupsToday")}
          value={day.data ? f.moneyShort(day.data.topups) : "…"}
        />
      </StatGrid>
      {studentId ? (
        <Till
          key={studentId}
          studentId={studentId}
          onDone={() => setStudentId(null)}
        />
      ) : (
        <FindStudent onPick={setStudentId} />
      )}
    </div>
  )
}

function FindStudent({ onPick }: { onPick: (id: string) => void }) {
  const t = useTranslations("canteen.counter")
  const [code, setCode] = useState("")
  const lookup = useMutation({
    mutationFn: () => lookupWallet(code.trim()),
    onSuccess: (w) => onPick(w.studentId),
    onError: (error) =>
      toast.add({
        title: t("notFound"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("scanTitle")}</h2>
          </CardTitle>
          <CardDescription>{t("scanHint")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (code.trim()) lookup.mutate()
            }}
          >
            <Label htmlFor="canteen-code" className="sr-only">
              {t("admissionNumber")}
            </Label>
            <Input
              id="canteen-code"
              autoFocus
              autoComplete="off"
              placeholder={t("admissionNumber")}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Button type="submit" disabled={!code.trim() || lookup.isPending}>
              <ScanLineIcon data-icon="inline-start" />
              {t("find")}
            </Button>
          </form>
        </CardContent>
      </Card>
      <Can permission="students:read">
        <Card>
          <CardContent className="pt-6">
            <StudentSearch onPick={onPick} />
          </CardContent>
        </Card>
      </Can>
    </div>
  )
}

function Till({
  studentId,
  onDone,
}: {
  studentId: string
  onDone: () => void
}) {
  const t = useTranslations("canteen.counter")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const statement = useQuery(walletQuery(studentId))
  const menu = useQuery(menuQuery())
  const day = useQuery(canteenTodayQuery())
  const [cart, setCart] = useState<CartLine[]>([])
  const [custom, setCustom] = useState({ name: "", price: "" })
  const [attempt, setAttempt] = useState(() => randomId())

  const total = cart.reduce((n, l) => n + l.price * l.quantity, 0)
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: canteenKeys.all })

  function add(item: CanteenItem) {
    setCart((c) => {
      const found = c.find((l) => l.itemId === item.id)
      if (found) {
        return c.map((l) =>
          l === found ? { ...l, quantity: l.quantity + 1 } : l
        )
      }
      return [
        ...c,
        {
          key: item.id,
          itemId: item.id,
          name: item.name,
          price: item.price,
          quantity: 1,
        },
      ]
    })
  }

  function bump(key: string, by: number) {
    setCart((c) =>
      c
        .map((l) => (l.key === key ? { ...l, quantity: l.quantity + by } : l))
        .filter((l) => l.quantity > 0)
    )
  }

  const charge = useMutation({
    mutationFn: () =>
      sell(
        {
          studentId,
          lines: cart.map((l) =>
            l.itemId
              ? { itemId: l.itemId, quantity: l.quantity }
              : { name: l.name, price: l.price, quantity: l.quantity }
          ),
        },
        attempt
      ),
    onSuccess: async (r) => {
      setAttempt(randomId())
      toast.add({
        title: t("charged", { amount: f.money(r.total) }),
        description: t("balanceNow", { amount: f.money(r.wallet.balance) }),
        type: "success",
      })
      await refresh()
      onDone()
    },
    onError: (error) =>
      toast.add({
        title: t("chargeFailed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })

  const undo = useMutation({
    mutationFn: reverseSale,
    onSuccess: async () => {
      toast.add({ title: t("undone"), type: "success" })
      await refresh()
    },
    onError: (error) =>
      toast.add({
        title: t("undoFailed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })

  if (statement.isPending) return <Skeleton className="h-80 rounded-xl" />
  if (!statement.data) return null
  const w = statement.data.wallet
  const todays = statement.data.transactions.filter(
    (x) =>
      x.kind === "purchase" && !x.reversed && x.businessDate === day.data?.date
  )
  const frozen = w.status === "frozen"
  const tooMuch = total > w.canSpend

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <h2>{w.studentName}</h2>
            {frozen && <Badge variant="destructive">{t("frozen")}</Badge>}
            {w.low && !frozen && <Badge variant="outline">{t("low")}</Badge>}
          </CardTitle>
          <CardDescription>
            {[w.className, w.sectionName].filter(Boolean).join(" ")} ·{" "}
            {w.admissionNumber}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div>
              <dt className="text-muted-foreground">{t("balance")}</dt>
              <dd className="font-display text-2xl font-semibold tabular-nums">
                {f.money(w.balance)}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">{t("canSpend")}</dt>
              <dd className="font-display text-2xl font-semibold tabular-nums">
                {f.money(w.canSpend)}
              </dd>
            </div>
            {w.dailyLimit !== null && (
              <div className="col-span-2 text-xs text-muted-foreground">
                {t("limitLine", {
                  spent: f.money(w.spentToday),
                  limit: f.money(w.dailyLimit),
                })}
              </div>
            )}
          </dl>
          {todays.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">
                {t("todaySales")}
              </span>
              <ul className="flex flex-col divide-y text-sm">
                {todays.map((x) => (
                  <li key={x.id} className="flex items-center gap-2 py-1.5">
                    <span className="flex-1 truncate">{x.description}</span>
                    <span className="tabular-nums">{f.money(-x.amount)}</span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("undo", { what: x.description })}
                      disabled={undo.isPending}
                      onClick={() => undo.mutate(x.id)}
                    >
                      <Undo2Icon />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Button variant="outline" onClick={onDone}>
            <XIcon data-icon="inline-start" />
            {t("nextStudent")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>{t("whatTheyTook")}</h2>
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {menu.data?.length ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {menu.data.map((item) => (
                <Button
                  key={item.id}
                  variant="outline"
                  className="h-auto flex-col items-start py-2"
                  disabled={frozen}
                  onClick={() => add(item)}
                >
                  <span className="font-medium">{item.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {f.money(item.price)}
                  </span>
                </Button>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{t("noMenu")}</p>
          )}
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              const paise = Math.round(Number(custom.price) * 100)
              if (!custom.name.trim() || paise <= 0) return
              setCart((c) => [
                ...c,
                {
                  key: randomId(),
                  name: custom.name.trim(),
                  price: paise,
                  quantity: 1,
                },
              ])
              setCustom({ name: "", price: "" })
            }}
          >
            <div className="flex flex-1 flex-col gap-1.5">
              <Label htmlFor="custom-name" className="text-xs">
                {t("otherItem")}
              </Label>
              <Input
                id="custom-name"
                maxLength={80}
                value={custom.name}
                onChange={(e) =>
                  setCustom((c) => ({ ...c, name: e.target.value }))
                }
              />
            </div>
            <div className="flex w-28 flex-col gap-1.5">
              <Label htmlFor="custom-price" className="text-xs">
                {t("price", { symbol: currencySymbol(f.currency) })}
              </Label>
              <Input
                id="custom-price"
                type="number"
                min={1}
                step="0.01"
                inputMode="decimal"
                value={custom.price}
                onChange={(e) =>
                  setCustom((c) => ({ ...c, price: e.target.value }))
                }
              />
            </div>
            <Button type="submit" variant="outline" disabled={frozen}>
              <PlusIcon data-icon="inline-start" />
              {t("add")}
            </Button>
          </form>

          {cart.length > 0 && (
            <ul className="flex flex-col divide-y rounded-lg border">
              {cart.map((l) => (
                <li key={l.key} className="flex items-center gap-2 px-3 py-2">
                  <span className="flex-1 truncate text-sm">{l.name}</span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("less", { name: l.name })}
                    onClick={() => bump(l.key, -1)}
                  >
                    <MinusIcon />
                  </Button>
                  <span className="w-6 text-center text-sm tabular-nums">
                    {f.number(l.quantity)}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("more", { name: l.name })}
                    onClick={() => bump(l.key, 1)}
                  >
                    <PlusIcon />
                  </Button>
                  <span className="w-20 text-right text-sm tabular-nums">
                    {f.money(l.price * l.quantity)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center justify-between border-t pt-3">
            <span className="text-sm text-muted-foreground">{t("total")}</span>
            <span className="font-display text-2xl font-semibold tabular-nums">
              {f.money(total)}
            </span>
          </div>
          {tooMuch && total > 0 && (
            <p className="text-sm text-destructive">
              {frozen ? t("frozenHint") : t("tooMuch")}
            </p>
          )}
          <Button
            size="lg"
            disabled={!cart.length || tooMuch || charge.isPending}
            onClick={() => charge.mutate()}
          >
            {t("charge", { amount: f.money(total) })}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
