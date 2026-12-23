import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Screen, T } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { LOCALES, useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';

export default function SettingsScreen() {
  const { t, locale, setLocale } = useI18n();
  const { school, session, signOut } = useAuth();
  const user = session?.user;

  function confirmSignOut() {
    if (Platform.OS === 'web') {
      // React Native Web has no button alerts (web is only a dev preview).
      if (globalThis.confirm?.(t.settings.signOutConfirm)) void signOut();
      return;
    }
    Alert.alert(t.settings.signOutConfirm, undefined, [
      { text: t.common.cancel, style: 'cancel' },
      { text: t.settings.signOut, style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  return (
    <Screen edges={['bottom']}>
      <Card>
        <T variant="label">{t.settings.language}</T>
        <View style={styles.segment} accessibilityRole="radiogroup">
          {LOCALES.map((l) => {
            const on = l.code === locale;
            return (
              <Pressable
                key={l.code}
                onPress={() => setLocale(l.code)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={[styles.option, on && styles.optionOn]}>
                <Text style={[styles.optionText, on && styles.optionTextOn]}>{l.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>
      <Card>
        <T variant="label">{t.settings.school}</T>
        <T>{school?.name}</T>
        <T variant="label" style={{ marginTop: space.sm }}>
          {t.settings.account}
        </T>
        <T>{user?.name}</T>
        <T variant="muted">{user?.phone ?? user?.email}</T>
      </Card>
      <Button kind="danger" label={t.settings.signOut} onPress={confirmSignOut} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderRadius: radius.sm,
    padding: 3,
  },
  option: { flex: 1, paddingVertical: space.sm, alignItems: 'center', borderRadius: radius.sm - 2 },
  optionOn: { backgroundColor: colors.card, shadowOpacity: 0.08, shadowRadius: 2, elevation: 1 },
  optionText: { color: colors.muted, fontWeight: '600' },
  optionTextOn: { color: colors.text },
});
