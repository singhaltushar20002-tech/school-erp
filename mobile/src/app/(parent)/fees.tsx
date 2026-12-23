import { useQuery } from '@tanstack/react-query';
import { StyleSheet, View } from 'react-native';

import { Badge, Card, Empty, QueryView, Row, Screen, T } from '@/components/ui';
import { colors, space, type Tone } from '@/constants/theme';
import { feesQuery, type Invoice, type InvoiceStatus } from '@/features/portal/api';
import { ChildHeader, useChild } from '@/features/portal/child-context';
import { fmt, formatMoney, useI18n } from '@/i18n';

const statusTone: Record<InvoiceStatus, Tone> = {
  open: 'danger',
  partially_paid: 'warning',
  paid: 'success',
  cancelled: 'neutral',
};

function InvoiceCard({ invoice }: { invoice: Invoice }) {
  const { t, date } = useI18n();
  const left = invoice.lines.reduce((sum, l) => sum + l.outstanding, 0);
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="label">{invoice.number}</T>
        <Badge label={t.fees.status[invoice.status]} tone={statusTone[invoice.status]} />
      </Row>
      {invoice.lines.map((l) => (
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
    </Card>
  );
}

export default function Fees() {
  const { t } = useI18n();
  const { child } = useChild();
  const query = useQuery(feesQuery(child.studentId));
  return (
    <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <ChildHeader title={t.fees.title} />
      <QueryView query={query}>
        {(s) => {
          const order: Record<InvoiceStatus, number> = { open: 0, partially_paid: 0, paid: 1, cancelled: 2 };
          const invoices = [...s.invoices].sort(
            (a, b) => order[a.status] - order[b.status] || b.dueDate.localeCompare(a.dueDate),
          );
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
              </Card>
              <T variant="heading">{t.fees.invoices}</T>
              {invoices.length === 0 ? (
                <Empty text={t.fees.empty} />
              ) : (
                invoices.map((inv) => <InvoiceCard key={inv.id} invoice={inv} />)
              )}
            </>
          );
        }}
      </QueryView>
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
});
