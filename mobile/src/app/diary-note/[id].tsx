import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { FileLink } from '@/components/file-link';
import { Badge, Card, QueryView, Row, Screen, T } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { byRoll, diaryNoteQuery } from '@/features/staff/api';
import { fmt, useI18n } from '@/i18n';

export default function DiaryNoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, date } = useI18n();
  const query = useQuery(diaryNoteQuery(id));
  return (
    <QueryView query={query}>
      {(n) => {
        const seen = n.roster.filter((r) => r.seenAt).length;
        return (
          <Screen edges={[]} onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
            <Stack.Screen options={{ title: t.diary.categories[n.category] }} />
            <Card>
              <T variant="label">
                {n.className} · {n.sectionName} · {date(n.entryDate)}
              </T>
              <T variant="heading">{n.title}</T>
              <T>{n.body}</T>
              {n.fileLinks.map((f) => (
                <FileLink key={f.fileId} name={f.name} url={f.url} />
              ))}
            </Card>
            <T variant="heading">{fmt(t.write.seenCount, { n: seen, total: n.roster.length })}</T>
            <Card style={{ gap: 0, paddingVertical: space.xs }}>
              {byRoll(n.roster).map((r, i) => (
                <View key={r.studentId} style={[styles.row, i > 0 && styles.divider]}>
                  <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                    <T style={{ flexShrink: 1 }}>
                      {r.rollNo ? `${r.rollNo}. ` : ''}
                      {r.name}
                    </T>
                    {r.seenAt ? (
                      <Badge label={t.write.seen} tone="success" />
                    ) : (
                      <Badge label={t.write.notSeen} tone="neutral" />
                    )}
                  </Row>
                  {r.seenAt && r.signerName ? (
                    <T variant="small">{fmt(t.diary.seenBy, { name: r.signerName, date: date(r.seenAt) })}</T>
                  ) : null}
                  {r.reply ? <T variant="muted">“{r.reply}”</T> : null}
                </View>
              ))}
            </Card>
          </Screen>
        );
      }}
    </QueryView>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: space.sm, gap: 2 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
