import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, Linking, Modal, Platform, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import { Button, T, errorText } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { fmt, formatMoney, useI18n } from '@/i18n';
import { idempotencyKey } from '@/lib/api';
import { useAuth } from '@/lib/auth';

import { createPaymentOrder, verifyPaymentOrder, type PaymentOrder } from './api';

/**
 * Online payment, the same flow as the website (doc/online-payments.md):
 * the backend makes an order for the bills, the gateway's checkout takes
 * the money, and the backend verifies what the checkout handed back and
 * issues the receipt. Razorpay's own checkout runs in a web view; UPI
 * links it opens are handed to the phone's UPI apps.
 */

type Outcome = { kind: 'done'; payload: Record<string, unknown> } | { kind: 'closed' } | { kind: 'error'; message: string };

function checkoutHtml(options: Record<string, unknown>) {
  const json = JSON.stringify(options).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<script src="https://checkout.razorpay.com/v1/checkout.js"></script></head><body style="background:#fff">
<script>
function post(m){window.ReactNativeWebView.postMessage(JSON.stringify(m));}
var opts=${json};
if(opts.prefill){for(var k in opts.prefill){if(opts.prefill[k]===null||opts.prefill[k]==='')delete opts.prefill[k];}}
opts.handler=function(r){post({kind:'done',payload:r});};
opts.modal={ondismiss:function(){post({kind:'closed'});},confirm_close:true};
opts.retry={enabled:true};
window.onload=function(){
  if(!window.Razorpay){post({kind:'error',message:'Razorpay checkout could not be loaded'});return;}
  try{new Razorpay(opts).open();}catch(e){post({kind:'error',message:String(e)});}
};
</script></body></html>`;
}

export function useCheckout(): {
  pay: (studentIds: string[], invoiceIds: string[]) => Promise<void>;
  busy: boolean;
  element: ReactNode;
} {
  const { t } = useI18n();
  const { school } = useAuth();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<PaymentOrder | null>(null);
  const settle = useRef<((o: Outcome) => void) | null>(null);

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['portal'] });
  }

  async function finish(o: PaymentOrder, outcome: Outcome) {
    if (outcome.kind === 'closed') {
      Alert.alert(t.pay.closed);
      return;
    }
    if (outcome.kind === 'error') {
      Alert.alert(t.pay.failed, outcome.message);
      return;
    }
    const result = await verifyPaymentOrder(o.id, outcome.payload);
    refresh();
    if (result.status === 'paid') {
      Alert.alert(
        t.pay.success,
        result.excess > 0
          ? fmt(t.pay.excess, { amount: formatMoney(result.excess) })
          : fmt(t.pay.successBody, { amount: formatMoney(result.amount) }),
      );
    } else {
      Alert.alert(t.pay.failed, result.failureReason ?? undefined);
    }
  }

  function razorpay(o: PaymentOrder): Promise<Outcome> {
    return new Promise((resolve) => {
      settle.current = (outcome) => {
        settle.current = null;
        setOrder(null);
        resolve(outcome);
      };
      setOrder(o);
    });
  }

  function testGateway(o: PaymentOrder): Promise<Outcome> {
    return new Promise((resolve) => {
      Alert.alert(t.pay.testTitle, fmt(t.pay.testBody, { amount: formatMoney(o.amount) }), [
        { text: t.common.cancel, style: 'cancel', onPress: () => resolve({ kind: 'closed' }) },
        { text: t.pay.testFail, onPress: () => resolve({ kind: 'done', payload: { outcome: 'failure' } }) },
        { text: t.pay.testPay, onPress: () => resolve({ kind: 'done', payload: { outcome: 'success' } }) },
      ]);
    });
  }

  async function pay(studentIds: string[], invoiceIds: string[]) {
    if (busy || invoiceIds.length === 0) return;
    setBusy(true);
    try {
      const o = await createPaymentOrder({ studentIds, invoiceIds }, idempotencyKey());
      if (o.status === 'paid') {
        refresh();
        Alert.alert(t.pay.success);
        return;
      }
      if (o.gateway === 'razorpay') await finish(o, await razorpay(o));
      else if (o.gateway === 'test') await finish(o, await testGateway(o));
      else Alert.alert(t.pay.failed, o.gateway);
    } catch (err) {
      Alert.alert(t.pay.failed, errorText(err, t.common.error, t.common.offline));
    } finally {
      setBusy(false);
    }
  }

  function onMessage(e: WebViewMessageEvent) {
    try {
      settle.current?.(JSON.parse(e.nativeEvent.data) as Outcome);
    } catch {
      // Not ours.
    }
  }

  const element = (
    <Modal
      visible={order !== null}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => settle.current?.({ kind: 'closed' })}>
      <SafeAreaView style={styles.sheet}>
        <View style={styles.bar}>
          <T variant="heading">{order ? formatMoney(order.amount) : ''}</T>
          <Button kind="ghost" label={t.common.cancel} onPress={() => settle.current?.({ kind: 'closed' })} />
        </View>
        {order && Platform.OS !== 'web' ? (
          <WebView
            originWhitelist={['*']}
            source={{
              html: checkoutHtml({
                ...(order.checkout ?? {}),
                ...(school?.name ? { name: school.name } : {}),
                theme: { color: colors.primary },
              }),
              baseUrl: 'https://checkout.razorpay.com/',
            }}
            onMessage={onMessage}
            javaScriptEnabled
            setSupportMultipleWindows={false}
            startInLoadingState
            renderLoading={() => <ActivityIndicator style={{ marginTop: space.xl }} color={colors.primary} />}
            onShouldStartLoadWithRequest={(req) => {
              // UPI and bank apps open outside the web view.
              if (/^(https?|about|data|blob):/i.test(req.url)) return true;
              void Linking.openURL(req.url).catch(() => {});
              return false;
            }}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );

  return { pay, busy, element };
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: '#fff' },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
});
