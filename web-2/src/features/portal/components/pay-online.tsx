"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CreditCardIcon, FlaskConicalIcon } from "lucide-react"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { useState } from "react"

import { Button } from "~/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "~/components/ui/card"
import { Checkbox } from "~/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { toast } from "~/components/ui/toast"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"
import { randomId } from "~/lib/random-id"

import {
  childKeys,
  createPaymentOrder,
  paymentOptionsQuery,
  verifyPaymentOrder,
  type PaymentOrder,
} from "../api"
import { razorpayCheckout, type CheckoutResult } from "../checkout"

export interface PayableBill {
  id: string
  period: string
  dueDate: string
  owed: number
  /** What the bill is for (fee heads, or the event's title). */
  label: string
}

/**
 * Pay now: the parent picks open bills (all by default), we start an
 * order, the gateway's checkout takes the money, and the receipt appears
 * under Receipts. Hidden when the school has online payment off.
 */
export function PayOnline({
  studentId,
  bills,
}: {
  studentId: string
  bills: PayableBill[]
}) {
  const t = useTranslations("portal.pay")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const options = useQuery(paymentOptionsQuery())
  const fromReminder = useSearchParams().get("pay") === "1"
  const [picked, setPicked] = useState<Set<string>>(
    () => new Set(bills.map((b) => b.id))
  )
  // One key per attempt: a retry after a network error is the same order.
  const [attempt, setAttempt] = useState(() => randomId())
  const [testOrder, setTestOrder] = useState<PaymentOrder | null>(null)

  const chosen = bills.filter((b) => picked.has(b.id))
  const total = chosen.reduce((n, b) => n + b.owed, 0)

  async function finish(order: PaymentOrder, result: CheckoutResult) {
    if (result.kind === "closed") {
      toast.add({ title: t("closed"), type: "info" })
      return
    }
    const done = await verifyPaymentOrder(order.id, result.payload)
    await Promise.all([
      // Fees, and the events card (a paid event shows as paid).
      queryClient.invalidateQueries({
        queryKey: ["portal", "children", studentId],
      }),
      queryClient.invalidateQueries({ queryKey: childKeys.payments }),
    ])
    if (done.status === "paid") {
      toast.add({
        title: t("paid", { amount: f.money(done.amount) }),
        description: done.excess > 0 ? t("excess") : t("paidHint"),
        type: "success",
      })
    } else {
      toast.add({
        title: t("failed"),
        description: done.failureReason ?? undefined,
        type: "error",
      })
    }
  }

  const pay = useMutation({
    mutationFn: async () => {
      const order = await createPaymentOrder(
        { studentIds: [studentId], invoiceIds: chosen.map((b) => b.id) },
        attempt
      )
      setAttempt(randomId())
      if (order.gateway === "test") {
        setTestOrder(order)
        return
      }
      if (order.gateway === "razorpay") {
        await finish(order, await razorpayCheckout(order.checkout ?? {}))
        return
      }
      throw new Error(`Unknown gateway ${order.gateway}`)
    },
    onError: (error) =>
      toast.add({
        title: t("startFailed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })

  const confirmTest = useMutation({
    mutationFn: (outcome: "success" | "failure") =>
      finish(testOrder!, { kind: "done", payload: { outcome } }),
    onSettled: () => setTestOrder(null),
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })

  if (!options.data?.enabled || bills.length === 0) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{t("title")}</h2>
        </CardTitle>
        <CardDescription>{t("hint")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ul className="flex flex-col divide-y">
          {bills.map((b) => (
            <li key={b.id} className="py-2 first:pt-0 last:pb-0">
              <label className="flex items-center gap-3">
                <Checkbox
                  checked={picked.has(b.id)}
                  onCheckedChange={(on) =>
                    setPicked((s) => {
                      const next = new Set(s)
                      if (on) next.add(b.id)
                      else next.delete(b.id)
                      return next
                    })
                  }
                />
                <span className="flex flex-1 flex-col">
                  <span className="text-sm font-medium">
                    {f.month(b.period)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {b.label} · {t("dueOn", { date: f.date(b.dueDate) })}
                  </span>
                </span>
                <span className="text-sm tabular-nums">{f.money(b.owed)}</span>
              </label>
            </li>
          ))}
        </ul>
        <Button
          size="lg"
          autoFocus={fromReminder}
          disabled={total <= 0 || pay.isPending}
          onClick={() => pay.mutate()}
        >
          <CreditCardIcon data-icon="inline-start" />
          {t("payAmount", { amount: f.money(total) })}
        </Button>
        <p className="text-xs text-muted-foreground">{t("counterToo")}</p>
      </CardContent>

      <Dialog
        open={!!testOrder}
        onOpenChange={(o) => {
          if (!o && !confirmTest.isPending) {
            const order = testOrder
            setTestOrder(null)
            if (order) void finish(order, { kind: "closed" })
          }
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FlaskConicalIcon className="size-4" />
              {t("testTitle")}
            </DialogTitle>
            <DialogDescription>{t("testHint")}</DialogDescription>
          </DialogHeader>
          <p className="text-center font-display text-3xl font-semibold tabular-nums">
            {testOrder ? f.money(testOrder.amount) : null}
          </p>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={confirmTest.isPending}
              onClick={() => confirmTest.mutate("failure")}
            >
              {t("testFail")}
            </Button>
            <Button
              disabled={confirmTest.isPending}
              onClick={() => confirmTest.mutate("success")}
            >
              {t("testPay")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
