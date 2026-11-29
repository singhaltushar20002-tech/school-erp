"use client"

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { SearchIcon, Trash2Icon } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"

import { Badge } from "~/components/ui/badge"
import { Button } from "~/components/ui/button"
import { Checkbox } from "~/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "~/components/ui/empty"
import { Input } from "~/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "~/components/ui/input-group"
import { Label } from "~/components/ui/label"
import { NativeSelect, NativeSelectOption } from "~/components/ui/native-select"
import { Skeleton } from "~/components/ui/skeleton"
import { Switch } from "~/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table"
import { toast } from "~/components/ui/toast"
import { useSchoolFormat } from "~/features/settings/use-school-format"
import { Pager } from "~/features/shell/components/pager"
import { useDebouncedValue } from "~/hooks/use-debounced-value"
import { isApiError } from "~/lib/api/errors"
import { currencySymbol } from "~/lib/format"
import { randomId } from "~/lib/random-id"

import {
  addMenuItem,
  canteenKeys,
  menuQuery,
  refundWallet,
  removeMenuItem,
  setWalletRules,
  topupAtOffice,
  updateMenuItem,
  walletsQuery,
  type WalletView,
} from "../api"

type Action = { kind: "topup" | "refund" | "rules"; wallet: WalletView }

/**
 * `/dashboard/canteen/wallets`: every student's balance; cash or UPI
 * top-ups at the office, refunds, daily limits and freezing a wallet.
 */
export function CanteenWallets() {
  const t = useTranslations("canteen.wallets")
  const f = useSchoolFormat()
  const [search, setSearch] = useState("")
  const q = useDebouncedValue(search.trim(), 300)
  const [low, setLow] = useState(false)
  const [page, setPage] = useState(1)
  const [action, setAction] = useState<Action | null>(null)
  const list = useQuery(walletsQuery(q, low, page))
  const rows = list.data?.items ?? []

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <InputGroup className="max-w-sm">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label={t("search")}
            placeholder={t("search")}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </InputGroup>
        <Label className="flex items-center gap-2 font-normal">
          <Checkbox
            checked={low}
            onCheckedChange={(on) => {
              setLow(!!on)
              setPage(1)
            }}
          />
          {t("onlyLow")}
        </Label>
      </div>
      {list.isPending ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : rows.length === 0 ? (
        <Empty className="border bg-card">
          <EmptyHeader>
            <EmptyTitle>{t("empty")}</EmptyTitle>
            <EmptyDescription>{t("emptyBody")}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("student")}</TableHead>
                <TableHead className="text-right">{t("balance")}</TableHead>
                <TableHead className="hidden md:table-cell">
                  {t("limit")}
                </TableHead>
                <TableHead>
                  <span className="sr-only">{t("actions")}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((w) => (
                <TableRow key={w.studentId}>
                  <TableCell>
                    <span className="font-medium">{w.studentName}</span>
                    <span className="block text-xs text-muted-foreground">
                      {[w.className, w.sectionName, w.admissionNumber]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {f.money(w.balance)}
                    {w.status === "frozen" ? (
                      <Badge variant="destructive" className="ms-2">
                        {t("frozen")}
                      </Badge>
                    ) : (
                      w.low && (
                        <Badge variant="outline" className="ms-2">
                          {t("low")}
                        </Badge>
                      )
                    )}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {w.dailyLimit === null ? "—" : f.money(w.dailyLimit)}
                  </TableCell>
                  <TableCell className="w-0 text-right whitespace-nowrap">
                    <Button
                      size="sm"
                      onClick={() => setAction({ kind: "topup", wallet: w })}
                    >
                      {t("topup")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setAction({ kind: "rules", wallet: w })}
                    >
                      {t("rules")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={w.balance <= 0}
                      onClick={() => setAction({ kind: "refund", wallet: w })}
                    >
                      {t("refund")}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <Pager
        page={page}
        pages={list.data?.meta.totalPages ?? 1}
        onPage={setPage}
      />
      {action && (
        <WalletDialog action={action} onClose={() => setAction(null)} />
      )}
    </div>
  )
}

function WalletDialog({
  action,
  onClose,
}: {
  action: Action
  onClose: () => void
}) {
  const t = useTranslations("canteen.wallets")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const w = action.wallet
  const [amount, setAmount] = useState("")
  const [channel, setChannel] = useState<"cash" | "upi">("cash")
  const [reference, setReference] = useState("")
  const [reason, setReason] = useState("")
  const [limit, setLimit] = useState(
    w.dailyLimit === null ? "" : String(w.dailyLimit / 100)
  )
  const [frozen, setFrozen] = useState(w.status === "frozen")
  const [key] = useState(() => randomId())
  const paise = Math.round(Number(amount) * 100)

  const save = useMutation({
    mutationFn: () => {
      if (action.kind === "topup") {
        return topupAtOffice(
          {
            studentId: w.studentId,
            amount: paise,
            channel,
            reference: reference.trim() || undefined,
          },
          key
        )
      }
      if (action.kind === "refund") {
        return refundWallet(
          { studentId: w.studentId, amount: paise, reason: reason.trim() },
          key
        )
      }
      return setWalletRules(w.studentId, {
        dailyLimit: limit.trim() ? Math.round(Number(limit) * 100) : null,
        status: frozen ? "frozen" : "active",
      })
    },
    onSuccess: async (next) => {
      toast.add({
        title: t(`${action.kind}Done`),
        description: t("balanceNow", { amount: f.money(next.balance) }),
        type: "success",
      })
      await queryClient.invalidateQueries({ queryKey: canteenKeys.all })
      onClose()
    },
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })

  const valid =
    action.kind === "rules"
      ? !limit.trim() || Number(limit) >= 1
      : paise >= 100 &&
        (action.kind === "topup" || (paise <= w.balance && !!reason.trim()))
  const symbol = currencySymbol(f.currency)

  return (
    <Dialog open onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {t(`${action.kind}Title`, { name: w.studentName })}
          </DialogTitle>
          <DialogDescription>
            {t("balanceNow", { amount: f.money(w.balance) })}
          </DialogDescription>
        </DialogHeader>
        {action.kind === "rules" ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="w-limit">{t("limitLabel", { symbol })}</Label>
              <Input
                id="w-limit"
                type="number"
                min={1}
                inputMode="decimal"
                placeholder={t("noLimit")}
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
              />
            </div>
            <Label className="flex items-center gap-2 font-normal">
              <Switch checked={frozen} onCheckedChange={setFrozen} />
              {t("freeze")}
            </Label>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="w-amount">{t("amount", { symbol })}</Label>
              <Input
                id="w-amount"
                type="number"
                min={1}
                step="0.01"
                inputMode="decimal"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            {action.kind === "topup" ? (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="w-channel">{t("paidBy")}</Label>
                  <NativeSelect
                    id="w-channel"
                    className="w-full"
                    value={channel}
                    onChange={(e) =>
                      setChannel(e.target.value as "cash" | "upi")
                    }
                  >
                    <NativeSelectOption value="cash">
                      {t("cash")}
                    </NativeSelectOption>
                    <NativeSelectOption value="upi">
                      {t("upi")}
                    </NativeSelectOption>
                  </NativeSelect>
                </div>
                {channel === "upi" && (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="w-ref">{t("upiRef")}</Label>
                    <Input
                      id="w-ref"
                      maxLength={100}
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                    />
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="w-reason">{t("reason")}</Label>
                <Input
                  id="w-reason"
                  maxLength={200}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </div>
            )}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("cancel")}
          </Button>
          <Button
            disabled={!valid || save.isPending}
            onClick={() => save.mutate()}
          >
            {t(`${action.kind}Confirm`)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** `/dashboard/canteen/menu`: the counter's quick buttons. */
export function CanteenMenu() {
  const t = useTranslations("canteen.menu")
  const f = useSchoolFormat()
  const queryClient = useQueryClient()
  const menu = useQuery(menuQuery(true))
  const [name, setName] = useState("")
  const [price, setPrice] = useState("")
  const paise = Math.round(Number(price) * 100)
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: canteenKeys.all })
  const run = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: refresh,
    onError: (error) =>
      toast.add({
        title: t("failed"),
        description: isApiError(error) ? error.message : undefined,
        type: "error",
      }),
  })

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <form
        className="flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim() || paise <= 0) return
          run.mutate(async () => {
            await addMenuItem({ name: name.trim(), price: paise })
            setName("")
            setPrice("")
          })
        }}
      >
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor="m-name">{t("name")}</Label>
          <Input
            id="m-name"
            maxLength={80}
            placeholder={t("namePlaceholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="flex w-32 flex-col gap-1.5">
          <Label htmlFor="m-price">
            {t("price", { symbol: currencySymbol(f.currency) })}
          </Label>
          <Input
            id="m-price"
            type="number"
            min={1}
            step="0.01"
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
          />
        </div>
        <Button
          type="submit"
          disabled={!name.trim() || paise <= 0 || run.isPending}
        >
          {t("add")}
        </Button>
      </form>
      {menu.isPending ? (
        <Skeleton className="h-40 rounded-xl" />
      ) : !menu.data?.length ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-xl border bg-card">
          {menu.data.map((item) => (
            <li key={item.id} className="flex items-center gap-3 px-4 py-2">
              <span className="flex-1 font-medium">{item.name}</span>
              <span className="tabular-nums">{f.money(item.price)}</span>
              <Label className="flex items-center gap-2 text-xs font-normal">
                <Switch
                  checked={item.isActive}
                  onCheckedChange={(on) =>
                    run.mutate(() => updateMenuItem(item.id, { isActive: on }))
                  }
                />
                {t("onSale")}
              </Label>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={t("remove", { name: item.name })}
                disabled={run.isPending}
                onClick={() => run.mutate(() => removeMenuItem(item.id))}
              >
                <Trash2Icon />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
