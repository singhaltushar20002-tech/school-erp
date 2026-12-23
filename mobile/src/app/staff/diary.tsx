import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { Badge, Button, Card, Empty, QueryView, Row, Screen, T } from '@/components/ui';
import { diaryListQuery, usePermissions } from '@/features/staff/api';
import { StaffHeader } from '@/features/staff/header';
import { fmt, useI18n } from '@/i18n';

export default function StaffDiary() {
  const { t, date } = useI18n();
  const { can } = usePermissions();
  const query = useQuery({ ...diaryListQuery(), enabled: can('homework:read') });

  if (!can('homework:read')) {
    return (
      <Screen>
        <StaffHeader title={t.staffTabs.diary} />
        <Empty text={t.common.noAccess} />
      </Screen>
    );
  }
  return (
    <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <StaffHeader title={t.staffTabs.diary} />
      {can('homework:manage') ? <Button label={t.write.new} onPress={() => router.push('/diary-new')} /> : null}
      <QueryView query={query}>
        {(notes) =>
          notes.length === 0 ? (
            <Empty text={t.diary.empty} />
          ) : (
            notes.map((n) => (
              <Card
                key={n.id}
                onPress={() => router.push({ pathname: '/diary-note/[id]', params: { id: n.id } })}
                accessibilityLabel={n.title}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T variant="label">
                    {n.className} · {n.sectionName} · {date(n.entryDate)}
                  </T>
                  <Badge label={t.diary.categories[n.category]} tone="primary" />
                </Row>
                <T variant="heading">{n.title}</T>
                <T variant="muted" numberOfLines={2}>
                  {n.body}
                </T>
                <T variant="small">
                  {n.studentIds.length > 0 ? fmt(t.write.forStudents, { n: n.studentIds.length }) : t.write.wholeClass}
                  {' · '}
                  {n.audience != null
                    ? fmt(t.write.seenCount, { n: n.seen, total: n.audience })
                    : fmt(t.write.seenOnly, { n: n.seen })}
                  {n.replies > 0 ? ` · ${fmt(t.write.replies, { n: n.replies })}` : ''}
                </T>
              </Card>
            ))
          )
        }
      </QueryView>
    </Screen>
  );
}
