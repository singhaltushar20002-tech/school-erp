"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { WalletIcon } from "lucide-react"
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
import { Switch } from "~/components/ui/switch"
import { toast } from "~/components/ui/toast"
import { StatGrid, StatTile } from "~/features/dashboard/components/stat-tile"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { currencySymbol } from "~/lib/format"
import { randomId } from "~/lib/random-id"
import { cn } from "~/lib/utils"

import {
  childWalletQuery,
  createTopupOrder,
  paymentOptionsQuery,
  setChildWalletRules,
  type PortalChild,
  type PortalWallet,
} from "../api"
import { ChildGate, PageFailed } from "./child-gate"
import { useCheckout } from "./use-checkout"

const PRESETS = [20000, 50000, 100000]

/**
 * `/student/canteen`: the child's canteen balance, adding money online,
 * what they bought, and the family's rules (daily limit, freeze).
 */
export function ChildCanteen() {
  const t = useTranslations("portal.canteen")
  return (
    <ChildGate title={(name) => t("title", { name })}>
      {(child) => <CanteenBody key={child.studentId} child={child} />}
    </ChildGate>
  )
}

function CanteenBody({ child }: { child: PortalChild }) {
  const t = useTranslations("portal.canteen")
  const f = useSchoolFormat()
  const wallet = useQuery(childWalletQuery(child.studentId))

  if (wallet.isPending) return <Skeleton className="h-64 rounded-xl" />
  if (wallet.isError) return <PageFailed retry={wallet.refetch} />
  const w = wallet.data.wallet

  return (
    <div className="flex flex-col gap-4">
      <StatGrid>
        <StatTile
          label={t("balance")}
          value={f.money(w.balance)}
          hint={w.low ? t("lowHint") : undefined}
        />
        <StatTile
          label={t("spentToday")}
          value={f.money(w.spentToday)}
          hint={
            w.dailyLimit !== null
              ? t("ofLimit", { limit: f.money(w.dailyLimit) })
              : undefined
          }
        />
      </StatGrid>
      {w.status === "frozen" && (
        <p className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm">
          {t("frozenNote")}
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Topup studentId={child.studentId} />
        <Rules studentId={child.studentId} wallet={w} />
      </div>
      <History rows={wallet.data.transactions} />
    </div>
  )
}

function Topup({ studentId }: { studentId: string }) {
  const t = useTranslations("portal.canteen")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const options = useQuery(paymentOptionsQuery())
  const [amount, setAmount] = useState(String(PRESETS[1] / 100))
  const [attempt, setAttempt] = useState(() => randomId())
  const paise = Math.round(Number(amount) * 100)

  const checkout = useCheckout(async (done) => {
    await queryClient.invalidateQueries({
      queryKey: childWalletQuery(studentId).queryKey,
    })
    if (done.status === "paid") {
      toast.add({
        title: t("added", { amount: f.money(done.amount) }),
        type: "success",
      })
    } else {
      toast.add({
        title: t("notAdded"),
        description: done.failureReason ?? undefined,
        type: "error",
      })
    }
  })

  const start = useMutation({
    mutationFn: async () => {
      const order = await createTopupOrder(
        { studentId, amount: paise },
        attempt
      )
      setAttempt(randomId())
      await checkout.open(order)
    },
    onError: (error) =>
      toast.add({
        title: t("notAdded"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("topupTitle")}</h2>
        </CardTitle>
        <CardDescription>
          {options.data?.enabled ? t("topupHint") : t("topupOffice")}
        </CardDescription>
      </CardHeader>
      {options.data?.enabled && (
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <Button
                key={p}
                type="button"
                variant={paise === p ? "default" : "outline"}
                onClick={() => setAmount(String(p / 100))}
              >
                {f.moneyShort(p)}
              </Button>
            ))}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="topup-amount">
              {t("otherAmount", { symbol: currencySymbol(f.currency) })}
            </Label>
            <Input
              id="topup-amount"
              type="number"
              min={1}
              step="1"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <Button
            size="lg"
            disabled={paise < 100 || start.isPending}
            onClick={() => start.mutate()}
          >
            <WalletIcon data-icon="inline-start" />
            {t("add", { amount: f.money(Math.max(paise, 0)) })}
          </Button>
          {checkout.dialog}
        </CardContent>
      )}
    </Card>
  )
}

function Rules({
  studentId,
  wallet,
}: {
  studentId: string
  wallet: PortalWallet["wallet"]
}) {
  const t = useTranslations("portal.canteen")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const [limit, setLimit] = useState(
    wallet.dailyLimit === null ? "" : String(wallet.dailyLimit / 100)
  )
  const save = useMutation({
    mutationFn: (body: {
      dailyLimit?: number | null
      status?: "active" | "frozen"
    }) => setChildWalletRules(studentId, body),
    onSuccess: async () => {
      toast.add({ title: t("saved"), type: "success" })
      await queryClient.invalidateQueries({
        queryKey: childWalletQuery(studentId).queryKey,
      })
    },
    onError: (error) =>
      toast.add({
        title: t("notSaved"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })
  const parsed = limit.trim() ? Math.round(Number(limit) * 100) : null

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("rulesTitle")}</h2>
        </CardTitle>
        <CardDescription>{t("rulesHint")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate({ dailyLimit: parsed })
          }}
        >
          <div className="flex flex-1 flex-col gap-1.5">
            <Label htmlFor="daily-limit">
              {t("dailyLimit", { symbol: currencySymbol(f.currency) })}
            </Label>
            <Input
              id="daily-limit"
              type="number"
              min={1}
              inputMode="numeric"
              placeholder={t("noLimit")}
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
            />
          </div>
          <Button
            type="submit"
            variant="outline"
            disabled={
              save.isPending ||
              (parsed !== null && parsed < 100) ||
              parsed === wallet.dailyLimit
            }
          >
            {t("save")}
          </Button>
        </form>
        <Label className="flex items-center gap-2 font-normal">
          <Switch
            checked={wallet.status === "frozen"}
            disabled={save.isPending}
            onCheckedChange={(on) =>
              save.mutate({ status: on ? "frozen" : "active" })
            }
          />
          {t("freeze")}
        </Label>
      </CardContent>
    </Card>
  )
}

function History({ rows }: { rows: PortalWallet["transactions"] }) {
  const t = useTranslations("portal.canteen")
  const f = useSchoolFormat()
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("historyTitle")}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!rows.length ? (
          <p className="text-sm text-muted-foreground">{t("noHistory")}</p>
        ) : (
          <ul className="flex flex-col divide-y">
            {rows.map((r) => (
              <li
                key={r.id}
                className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span
                    className={cn(
                      "truncate text-sm",
                      r.reversed && "text-muted-foreground line-through"
                    )}
                  >
                    {r.kind === "topup" ? t("kinds.topup") : r.description}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {f.dateTime(r.createdAt)}
                  </span>
                </span>
                {r.kind !== "purchase" && r.kind !== "topup" && (
                  <Badge variant="outline">{t(`kinds.${r.kind}`)}</Badge>
                )}
                <span
                  className={cn(
                    "text-sm font-medium tabular-nums",
                    r.amount > 0 && "text-primary"
                  )}
                >
                  {r.amount > 0 ? "+" : "−"}
                  {f.money(Math.abs(r.amount))}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
