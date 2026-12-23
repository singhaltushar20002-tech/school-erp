import { useQuery } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';

import { Badge, Button, Card, Empty, QueryView, Row, Screen, T } from '@/components/ui';
import { colors, space, type Tone } from '@/constants/theme';
import {
  feesQuery,
  payable,
  paymentOptionsQuery,
  paymentsQuery,
  type Invoice,
  type InvoiceStatus,
} from '@/features/portal/api';
import { useCheckout } from '@/features/portal/checkout';
import { ChildHeader, useChild } from '@/features/portal/child-context';
import { useReceipt } from '@/features/portal/receipt';
import { fmt, formatMoney, useI18n } from '@/i18n';

const statusTone: Record<InvoiceStatus, Tone> = {
  open: 'danger',
  partially_paid: 'warning',
  paid: 'success',
  cancelled: 'neutral',
};

function InvoiceCard({
  invoice,
  onPay,
  paying,
}: {
  invoice: Invoice;
  onPay?: () => void;
  paying: boolean;
}) {
  const { t, date } = useI18n();
  const left = invoice.outstanding;
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="label">{invoice.number}</T>
        <Badge label={t.fees.status[invoice.status]} tone={statusTone[invoice.status]} />
      </Row>
      {invoice.lines
        .filter((l) => !l.cancelled)
        .map((l) => (
          <Row key={l.id} style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
            <T style={{ flexShrink: 1 }}>{l.description}</T>
            <T>{formatMoney(l.net)}</T>
          </Row>
        ))}
      <View style={styles.divider} />
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="muted">{fmt(t.fees.due, { date: date(invoice.dueDate) })}</T>
        <T variant="heading">{formatMoney(invoice.netTotal)}</T>
      </Row>
      {left > 0 && invoice.status !== 'cancelled' ? (
        <T style={{ color: colors.danger, fontWeight: '600' }}>
          {fmt(t.fees.left, { amount: formatMoney(left) })}
        </T>
      ) : null}
      {onPay ? (
        <Button
          kind="secondary"
          label={fmt(t.pay.payAmount, { amount: formatMoney(left) })}
          onPress={onPay}
          loading={paying}
        />
      ) : null}
    </Card>
  );
}

function Payments() {
  const { t, date } = useI18n();
  const query = useQuery(paymentsQuery());
  const receipt = useReceipt();
  return (
    <QueryView query={query}>
      {(list) =>
        list.length === 0 ? (
          <Empty text={t.pay.noPayments} />
        ) : (
          <Card style={{ gap: 0, paddingVertical: space.sm }}>
            {list.map((p, i) => (
              <View key={p.id} style={[styles.payment, i > 0 && styles.rowDivider]}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T style={{ fontWeight: '600' }}>{formatMoney(p.amount)}</T>
                  <T variant="small">{date(p.receivedAt)}</T>
                </Row>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T variant="muted">
                    {p.receiptNumber ?? ''} · {t.pay.channels[p.channel as keyof typeof t.pay.channels] ?? p.channel}
                  </T>
                  {p.receiptStatus === 'cancelled' ? (
                    <Badge label={t.pay.receiptCancelled} tone="neutral" />
                  ) : p.receiptId ? (
                    <Button
                      kind="ghost"
                      label={receipt.loading === p.receiptId ? t.pay.preparing : t.pay.receipt}
                      onPress={() => void receipt.open(p.receiptId!)}
                      loading={receipt.loading === p.receiptId}
                    />
                  ) : null}
                </Row>
              </View>
            ))}
          </Card>
        )
      }
    </QueryView>
  );
}

export default function Fees() {
  const { t } = useI18n();
  const { child } = useChild();
  const query = useQuery(feesQuery(child.studentId));
  const options = useQuery(paymentOptionsQuery());
  const checkout = useCheckout();
  const online = options.data?.enabled === true;

  return (
    <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <ChildHeader title={t.fees.title} />
      <QueryView query={query}>
        {(s) => {
          const order: Record<InvoiceStatus, number> = { open: 0, partially_paid: 0, paid: 1, cancelled: 2 };
          const invoices = [...s.invoices].sort(
            (a, b) => order[a.status] - order[b.status] || a.dueDate.localeCompare(b.dueDate),
          );
          const due = invoices.filter(payable);
          const dueTotal = due.reduce((sum, inv) => sum + inv.outstanding, 0);
          const payBills = (ids: string[]) => void checkout.pay([child.studentId], ids);
          return (
            <>
              <Card>
                <T variant="label">{t.fees.outstanding}</T>
                <T variant="title" style={{ color: s.outstanding > 0 ? colors.danger : colors.success }}>
                  {formatMoney(s.outstanding)}
                </T>
                <Row style={{ justifyContent: 'space-between', marginTop: space.sm }}>
                  <Stat label={t.fees.billed} value={formatMoney(s.billed)} />
                  <Stat label={t.fees.discounts} value={formatMoney(s.discounts)} />
                  <Stat label={t.fees.paid} value={formatMoney(s.collected)} />
                </Row>
                {online && due.length > 0 ? (
                  <Button
                    label={fmt(t.pay.payAll, { amount: formatMoney(dueTotal) })}
                    onPress={() => payBills(due.map((i) => i.id))}
                    loading={checkout.busy}
                  />
                ) : null}
                {!online && due.length > 0 && options.data ? (
                  <T variant="muted">{t.pay.offline}</T>
                ) : null}
              </Card>
              <T variant="heading">{t.fees.invoices}</T>
              {invoices.length === 0 ? (
                <Empty text={t.fees.empty} />
              ) : (
                invoices.map((inv) => (
                  <InvoiceCard
                    key={inv.id}
                    invoice={inv}
                    paying={checkout.busy}
                    onPay={online && payable(inv) && due.length > 1 ? () => payBills([inv.id]) : undefined}
                  />
                ))
              )}
              <T variant="heading">{t.pay.history}</T>
              <Payments />
            </>
          );
        }}
      </QueryView>
      {checkout.element}
    </Screen>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <T variant="small">{label}</T>
      <T style={{ fontWeight: '600' }}>{value}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 4 },
  payment: { paddingVertical: space.sm, gap: 2 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
