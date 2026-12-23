import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Row, T } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { useI18n } from '@/i18n';

/** A tab's title with the settings button, plus an optional line below. */
export function StaffHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: space.xs }}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <T variant="title" style={{ flexShrink: 1 }}>
          {title}
        </T>
        <Pressable
          onPress={() => router.push('/settings')}
          accessibilityRole="button"
          accessibilityLabel={t.common.settings}
          hitSlop={12}
          style={styles.settings}>
          <Text style={{ fontSize: 20, color: colors.text }}>⚙︎</Text>
        </Pressable>
      </Row>
      {subtitle ? <T variant="muted">{subtitle}</T> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  settings: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
});
