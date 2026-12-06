"use client"

import { useMutation, useQuery } from "@tanstack/react-query"
import { FlaskConicalIcon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState, type ReactNode } from "react"

import { Button } from "~/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import { toast } from "~/components/ui/toast"
import { displaySettingsQuery } from "~/features/settings/api"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { isApiError } from "~/lib/api/errors"

import { verifyPaymentOrder, type PaymentOrder } from "../api"
import { razorpayCheckout, type CheckoutResult } from "../checkout"

/**
 * Opens the gateway's checkout for an order and verifies what it returns:
 * the test gateway's pretend dialog, or Razorpay. `onVerified` gets the
 * order as the server sees it afterwards (paid or failed). Render
 * `dialog` once next to the button.
 */
export function useCheckout(
  onVerified: (order: PaymentOrder) => void | Promise<void>
): { open: (order: PaymentOrder) => Promise<void>; dialog: ReactNode } {
  const t = useTranslations("portal.pay")
  const f = useSchoolFormat()
  const [testOrder, setTestOrder] = useState<PaymentOrder | null>(null)
  const school = useQuery(displaySettingsQuery()).data

  async function finish(order: PaymentOrder, result: CheckoutResult) {
    if (result.kind === "closed") {
      toast.add({ title: t("closed"), type: "info" })
      return
    }
    await onVerified(await verifyPaymentOrder(order.id, result.payload))
  }

  async function open(order: PaymentOrder) {
    if (order.gateway === "test") {
      setTestOrder(order)
      return
    }
    if (order.gateway === "razorpay") {
      await finish(
        order,
        await razorpayCheckout(order.checkout ?? {}, {
          name: school?.name,
          color: school?.colors.primary,
          logoUrl: school?.logoUrl,
        })
      )
      return
    }
    throw new Error(`Unknown gateway ${order.gateway}`)
  }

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

  const dialog = (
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
  )

  return { open, dialog }
}
