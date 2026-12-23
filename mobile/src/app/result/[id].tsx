import { useMutation, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { StyleSheet, View } from 'react-native';

import { Badge, Button, Card, ErrorLine, QueryView, Row, Screen, T, errorText } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { reportCardUrl, resultQuery } from '@/features/portal/api';
import { ChildProvider, useChild } from '@/features/portal/child-context';
import { fmt, useI18n } from '@/i18n';

export default function ResultScreen() {
  return (
    <ChildProvider>
      <Result />
    </ChildProvider>
  );
}

function Result() {
  const { t } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { child } = useChild();
  const query = useQuery(resultQuery(child.studentId, id));
  const card = useMutation({
    mutationFn: async () => {
      const { url } = await reportCardUrl(child.studentId, id);
      await WebBrowser.openBrowserAsync(url);
    },
  });
  return (
    <Screen edges={[]} onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <QueryView query={query}>
        {(r) => (
          <>
            <Card>
              <T variant="muted">{r.name}</T>
              <Row style={{ justifyContent: 'space-between' }}>
                <T variant="title">{r.grade ?? '—'}</T>
                {r.passed === null ? null : (
                  <Badge label={r.passed ? t.results.passed : t.results.failed} tone={r.passed ? 'success' : 'danger'} />
                )}
              </Row>
              {r.total !== null && r.fullMarks ? (
                <T>{fmt(t.results.total, { total: r.total, full: r.fullMarks, pct: r.percentage ?? '' })}</T>
              ) : null}
              <Row>
                {r.positionSection ? <T variant="muted">{fmt(t.results.positionSection, { n: r.positionSection })}</T> : null}
                {r.positionClass ? <T variant="muted">{fmt(t.results.positionClass, { n: r.positionClass })}</T> : null}
              </Row>
              {r.remarks ? <T style={{ fontStyle: 'italic' }}>“{r.remarks}”</T> : null}
            </Card>
            <T variant="heading">{t.results.subjects}</T>
            <Card style={{ gap: 0, paddingVertical: space.sm }}>
              {r.subjects.map((s, i) => (
                <View key={s.classSubjectId} style={[styles.row, i > 0 && styles.divider]}>
                  <T style={{ flex: 1 }}>{s.subjectName}</T>
                  <T style={styles.marks}>
                    {s.absent ? t.results.absent : s.marks === null ? '—' : `${s.marks}/${s.fullMarks}`}
                  </T>
                  <T style={[styles.grade, s.passed === false && { color: colors.danger }]}>{s.grade ?? ''}</T>
                </View>
              ))}
            </Card>
            <ErrorLine text={card.error ? errorText(card.error, t.common.error, t.common.offline) : null} />
            <Button kind="secondary" label={t.results.reportCard} onPress={() => card.mutate()} loading={card.isPending} />
          </>
        )}
      </QueryView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, gap: space.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  marks: { width: 72, textAlign: 'right' },
  grade: { width: 36, textAlign: 'right', fontWeight: '600' },
});
