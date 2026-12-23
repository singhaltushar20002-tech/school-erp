import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import { Alert } from 'react-native';

import { FileLink } from '@/components/file-link';
import { Badge, Button, Card, Empty, QueryView, Row, Screen, T, errorText } from '@/components/ui';
import { olympiadAction, olympiadsQuery, paymentOptionsQuery, type PortalOlympiad } from '@/features/portal/api';
import { useCheckout } from '@/features/portal/checkout';
import { ChildProvider, useChild } from '@/features/portal/child-context';
import { useReceipt } from '@/features/portal/receipt';
import { fmt, formatMoney, useI18n } from '@/i18n';

export default function OlympiadsScreen() {
  return (
    <ChildProvider>
      <Olympiads />
    </ChildProvider>
  );
}

function Olympiads() {
  const { t } = useI18n();
  const { child } = useChild();
  const query = useQuery(olympiadsQuery(child.studentId));
  const checkout = useCheckout();
  return (
    <Screen edges={[]} onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <T variant="muted">{child.name}</T>
      <QueryView query={query}>
        {(list) =>
          list.length === 0 ? (
            <Empty text={t.olympiads.empty} />
          ) : (
            list.map((o) => (
              <OlympiadCard
                key={o.id}
                olympiad={o}
                onPay={(invoiceId) => void checkout.pay([child.studentId], [invoiceId])}
                paying={checkout.busy}
              />
            ))
          )
        }
      </QueryView>
      {checkout.element}
    </Screen>
  );
}

function OlympiadCard({
  olympiad: o,
  onPay,
  paying,
}: {
  olympiad: PortalOlympiad;
  onPay: (invoiceId: string) => void;
  paying: boolean;
}) {
  const { t, date } = useI18n();
  const { child } = useChild();
  const queryClient = useQueryClient();
  const online = useQuery(paymentOptionsQuery()).data?.enabled === true;
  const receipt = useReceipt();
  const reg = o.registration?.status === 'registered' ? o.registration : null;

  const act = useMutation({
    mutationFn: (action: 'register' | 'withdraw') => olympiadAction(child.studentId, o.id, action),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['portal', 'children', child.studentId] }),
    onError: (err) => Alert.alert(t.common.error, errorText(err, t.common.error, t.common.offline)),
  });

  function confirm(action: 'register' | 'withdraw') {
    const title = action === 'register' ? t.olympiads.registerConfirm : t.olympiads.withdrawConfirm;
    const body =
      action === 'register' && o.fee > 0 ? fmt(t.olympiads.feeNote, { fee: formatMoney(o.fee) }) : undefined;
    Alert.alert(title, body, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: action === 'register' ? t.olympiads.register : t.olympiads.withdraw,
        style: action === 'withdraw' ? 'destructive' : 'default',
        onPress: () => act.mutate(action),
      },
    ]);
  }

  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="label">
          {o.subject} · {o.organiser}
        </T>
        {o.status !== 'open' ? (
          <Badge label={t.olympiads.status[o.status]} tone={o.status === 'cancelled' ? 'danger' : 'neutral'} />
        ) : reg ? (
          <Badge label={t.olympiads.registered} tone="success" />
        ) : null}
      </Row>
      <T variant="heading">{o.title}</T>
      {o.description ? <T>{o.description}</T> : null}
      <T variant="muted">
        {fmt(t.olympiads.exam, { date: date(o.examDate) })} ·{' '}
        {fmt(t.olympiads.deadline, { date: date(o.registrationDeadline) })}
      </T>
      <T style={{ fontWeight: '600' }}>{o.fee > 0 ? fmt(t.olympiads.fee, { fee: formatMoney(o.fee) }) : t.olympiads.free}</T>
      {o.files.map((f) => (
        <FileLink key={f.fileId} name={f.name} url={f.url} />
      ))}
      {o.website ? (
        <Button kind="ghost" label={t.olympiads.website} onPress={() => void WebBrowser.openBrowserAsync(o.website!)} />
      ) : null}

      {reg?.paid ? (
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="muted">
            {fmt(t.olympiads.paidOn, { date: date(reg.paidAt) })}
            {reg.receiptNumber ? ` · ${reg.receiptNumber}` : ''}
          </T>
          {reg.receiptId ? (
            <Button
              kind="ghost"
              label={receipt.loading ? t.pay.preparing : t.pay.receipt}
              loading={receipt.loading === reg.receiptId}
              onPress={() => void receipt.open(reg.receiptId!)}
            />
          ) : null}
        </Row>
      ) : null}
      {reg && !reg.paid && reg.invoiceId && reg.outstanding > 0 ? (
        online ? (
          <Button
            label={fmt(t.pay.payAmount, { amount: formatMoney(reg.outstanding) })}
            onPress={() => onPay(reg.invoiceId!)}
            loading={paying}
          />
        ) : (
          <T variant="muted">{t.pay.offline}</T>
        )
      ) : null}
      {!reg && o.canRegister ? (
        <Button label={t.olympiads.register} onPress={() => confirm('register')} loading={act.isPending} />
      ) : null}
      {reg?.canWithdraw ? (
        <Button kind="ghost" label={t.olympiads.withdraw} onPress={() => confirm('withdraw')} loading={act.isPending} />
      ) : null}
    </Card>
  );
}
