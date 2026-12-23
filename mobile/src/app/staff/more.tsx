import { router, type Href } from 'expo-router';

import { Card, Row, Screen, T } from '@/components/ui';
import { usePermissions } from '@/features/staff/api';
import { StaffHeader } from '@/features/staff/header';
import { useI18n } from '@/i18n';

export default function StaffMore() {
  const { t } = useI18n();
  const { can } = usePermissions();
  const items: { icon: string; label: string; hint: string; href: Href; show: boolean }[] = [
    { icon: '🙋', label: t.leaves.title, hint: t.leaves.hint, href: '/leaves', show: can('student_leaves:read') },
    { icon: '📢', label: t.notices.title, hint: t.more.noticesHint, href: '/staff-notices', show: can('notices:read') },
    { icon: '⚙︎', label: t.common.settings, hint: t.more.settingsHint, href: '/settings', show: true },
  ];
  return (
    <Screen>
      <StaffHeader title={t.staffTabs.more} />
      {items
        .filter((i) => i.show)
        .map((i) => (
          <Card key={i.label} onPress={() => router.push(i.href)} accessibilityLabel={i.label}>
            <Row style={{ flexWrap: 'nowrap' }}>
              <T style={{ fontSize: 26 }}>{i.icon}</T>
              <T style={{ flex: 1 }}>
                <T variant="heading">{i.label}</T>
                {'\n'}
                <T variant="muted">{i.hint}</T>
              </T>
              <T variant="muted">›</T>
            </Row>
          </Card>
        ))}
    </Screen>
  );
}
