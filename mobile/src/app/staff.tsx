import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, Card, Screen, T } from '@/components/ui';
import { space } from '@/constants/theme';
import { fmt, useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';

/** Teachers and the director: their screens come in Phases M3 and M4. */
export default function StaffHome() {
  const { t } = useI18n();
  const { session } = useAuth();
  const name = session?.user.name ?? session?.user.email ?? '';
  return (
    <Screen>
      <View style={{ marginTop: space.xl }}>
        <T variant="title">{fmt(t.staff.title, { name })}</T>
      </View>
      <Card>
        <T>{t.staff.body}</T>
      </Card>
      <Button kind="secondary" label={t.common.settings} onPress={() => router.push('/settings')} />
    </Screen>
  );
}
