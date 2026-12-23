import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert } from 'react-native';

import { errorText } from '@/components/ui';
import { useI18n } from '@/i18n';

import { receiptPdfUrl } from './api';

/** Makes a receipt's PDF and opens it; `loading` is the receipt being made. */
export function useReceipt() {
  const { t } = useI18n();
  const [loading, setLoading] = useState<string | null>(null);

  async function open(receiptId: string) {
    if (loading) return;
    setLoading(receiptId);
    try {
      await WebBrowser.openBrowserAsync(await receiptPdfUrl(receiptId));
    } catch (err) {
      Alert.alert(t.pay.receiptFailed, errorText(err, t.common.error, t.common.offline));
    } finally {
      setLoading(null);
    }
  }

  return { open, loading };
}
