import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { Badge, Card, Empty, QueryView, Row, Screen, T } from '@/components/ui';
import { resultsQuery } from '@/features/portal/api';
import { ChildProvider, useChild } from '@/features/portal/child-context';
import { fmt, useI18n } from '@/i18n';

export default function ResultsScreen() {
  return (
    <ChildProvider>
      <Results />
    </ChildProvider>
  );
}

function Results() {
  const { t, date } = useI18n();
  const { child } = useChild();
  const query = useQuery(resultsQuery(child.studentId));
  return (
    <Screen edges={[]} onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <T variant="muted">{child.name}</T>
      <QueryView query={query}>
        {(data) =>
          data.blocked ? (
            <Card>
              <T>{t.results.blocked}</T>
            </Card>
          ) : data.results.length === 0 ? (
            <Empty text={t.results.empty} />
          ) : (
            data.results.map((r) => (
              <Card
                key={r.id}
                accessibilityLabel={r.name}
                onPress={() => router.push({ pathname: '/result/[id]', params: { id: r.id } })}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T variant="heading" style={{ flexShrink: 1 }}>
                    {r.name}
                  </T>
                  {r.passed === null ? null : (
                    <Badge label={r.passed ? t.results.passed : t.results.failed} tone={r.passed ? 'success' : 'danger'} />
                  )}
                </Row>
                <Row>
                  {r.grade ? <T>{fmt(t.results.grade, { grade: r.grade })}</T> : null}
                  {r.positionClass ? <T variant="muted">{fmt(t.results.positionClass, { n: r.positionClass })}</T> : null}
                </Row>
                {r.publishedAt ? <T variant="small">{fmt(t.results.published, { date: date(r.publishedAt) })}</T> : null}
              </Card>
            ))
          )
        }
      </QueryView>
    </Screen>
  );
}
