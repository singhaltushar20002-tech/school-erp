import * as WebBrowser from 'expo-web-browser';
import { Pressable, Text } from 'react-native';

import { colors } from '@/constants/theme';

import { T } from './ui';

/** A file the school shared; opens in the in-app browser (PDF, Word, Excel…). */
export function FileLink({ name, url }: { name: string; url: string | null }) {
  if (!url) return <T variant="muted">📎 {name}</T>;
  return (
    <Pressable onPress={() => void WebBrowser.openBrowserAsync(url)} accessibilityRole="link" hitSlop={6}>
      <Text style={{ color: colors.primary, fontSize: 15 }}>📎 {name}</Text>
    </Pressable>
  );
}
