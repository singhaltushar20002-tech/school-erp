import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { Badge, Card, Empty, QueryView, Row, Screen, T } from '@/components/ui';
import { noticesQuery, openNotice, portalKeys, type PortalNotice } from '@/features/portal/api';
import { ChildHeader } from '@/features/portal/child-context';
import { useI18n } from '@/i18n';

function NoticeCard({ notice }: { notice: PortalNotice }) {
  const { t, date } = useI18n();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  function toggle() {
    setOpen((o) => !o);
    if (!notice.read) {
      // Opening marks it read on the server; refresh the list quietly.
      void openNotice(notice.id)
        .then(() => queryClient.invalidateQueries({ queryKey: portalKeys.notices }))
        .catch(() => {});
    }
  }

  return (
    <Card onPress={toggle} accessibilityLabel={notice.title}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="small">{date(notice.publishAt)}</T>
        <Row>
          {notice.pinned ? <Badge label={t.notices.pinned} tone="primary" /> : null}
          {!notice.read ? <Badge label={t.notices.new} tone="danger" /> : null}
        </Row>
      </Row>
      <T variant="heading">{notice.title}</T>
      <T numberOfLines={open ? undefined : 2}>{notice.body}</T>
    </Card>
  );
}

export default function Notices() {
  const { t } = useI18n();
  const query = useQuery(noticesQuery());
  return (
    <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <ChildHeader title={t.notices.title} />
      <QueryView query={query}>
        {(list) =>
          list.length === 0 ? (
            <Empty text={t.notices.empty} />
          ) : (
            [...list]
              .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.publishAt.localeCompare(a.publishAt))
              .map((n) => <NoticeCard key={n.id} notice={n} />)
          )
        }
      </QueryView>
    </Screen>
  );
}
