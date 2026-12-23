import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { Badge, Button, Card, Empty, QueryView, Row, Screen, T } from '@/components/ui';
import { noticeFeedQuery, usePermissions } from '@/features/staff/api';
import { useI18n } from '@/i18n';

export default function StaffNotices() {
  const { t, date } = useI18n();
  const { can } = usePermissions();
  const query = useQuery(noticeFeedQuery());
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Screen edges={[]} onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      {can('notices:manage') ? <Button label={t.post.new} onPress={() => router.push('/notice-new')} /> : null}
      <QueryView query={query}>
        {(list) =>
          list.length === 0 ? (
            <Empty text={t.notices.empty} />
          ) : (
            list.map((n) => (
              <Card key={n.id} onPress={() => setOpen((o) => (o === n.id ? null : n.id))} accessibilityLabel={n.title}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T variant="small">{date(n.publishAt)}</T>
                  <Row>
                    {n.pinned ? <Badge label={t.notices.pinned} tone="primary" /> : null}
                    <Badge label={t.post.audience[(n.audience.type as keyof typeof t.post.audience)] ?? n.audience.type} />
                  </Row>
                </Row>
                <T variant="heading">{n.title}</T>
                <T variant="muted" numberOfLines={open === n.id ? undefined : 2}>
                  {n.body}
                </T>
              </Card>
            ))
          )
        }
      </QueryView>
    </Screen>
  );
}
