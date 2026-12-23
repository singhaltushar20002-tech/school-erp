import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { Badge, Button, Card, Empty, QueryView, Row, Screen, T } from '@/components/ui';
import { homeworkListQuery, usePermissions } from '@/features/staff/api';
import { StaffHeader } from '@/features/staff/header';
import { fmt, useI18n } from '@/i18n';
import { isoDate } from '@/lib/dates';

export default function StaffHomework() {
  const { t, date } = useI18n();
  const { can } = usePermissions();
  const query = useQuery({ ...homeworkListQuery(), enabled: can('homework:read') });
  const today = isoDate();

  if (!can('homework:read')) {
    return (
      <Screen>
        <StaffHeader title={t.staffTabs.homework} />
        <Empty text={t.common.noAccess} />
      </Screen>
    );
  }
  return (
    <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <StaffHeader title={t.staffTabs.homework} />
      {can('homework:manage') ? (
        <Button label={t.setHw.new} onPress={() => router.push('/homework-new')} />
      ) : null}
      <QueryView query={query}>
        {(items) =>
          items.length === 0 ? (
            <Empty text={t.homework.empty} />
          ) : (
            items.map((h) => (
              <Card
                key={h.id}
                onPress={() => router.push({ pathname: '/homework-item/[id]', params: { id: h.id } })}
                accessibilityLabel={h.title}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T variant="label">
                    {h.subjectName} · {h.className} {h.sectionName}
                  </T>
                  <Badge
                    label={fmt(t.homework.due, { date: date(h.dueDate) })}
                    tone={h.dueDate < today ? 'neutral' : h.dueDate === today ? 'warning' : 'primary'}
                  />
                </Row>
                <T variant="heading">{h.title}</T>
                <T variant="muted">
                  {fmt(t.setHw.handedIn, { n: h.submitted, total: h.students ?? '–' })}
                  {h.attachments > 0 ? ` · 📎 ${h.attachments}` : ''}
                </T>
              </Card>
            ))
          )
        }
      </QueryView>
    </Screen>
  );
}
