import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { FileLink } from '@/components/file-link';
import { Badge, Button, Card, ErrorLine, QueryView, Screen, T, errorText } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { byRoll, homeworkDetailQuery, saveSubmissions, usePermissions, type HomeworkDetail } from '@/features/staff/api';
import { fmt, useI18n } from '@/i18n';

export default function HomeworkItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery(homeworkDetailQuery(id));
  return (
    <QueryView query={query}>
      {(hw) => <HomeworkItem key={hw.roster.filter((r) => r.submitted).length} hw={hw} onRefresh={() => void query.refetch()} refreshing={query.isRefetching} />}
    </QueryView>
  );
}

function HomeworkItem({ hw, onRefresh, refreshing }: { hw: HomeworkDetail; onRefresh: () => void; refreshing: boolean }) {
  const { t, date } = useI18n();
  const { can } = usePermissions();
  const manage = can('homework:manage');
  const queryClient = useQueryClient();
  const [ticked, setTicked] = useState(() => new Set(hw.roster.filter((r) => r.submitted).map((r) => r.enrollmentId)));
  const changed =
    hw.roster.some((r) => r.submitted !== ticked.has(r.enrollmentId));

  const save = useMutation({
    mutationFn: () => saveSubmissions(hw.id, [...ticked]),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['homework'] });
    },
  });

  const toggle = (id: string) =>
    setTicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <Screen edges={[]} onRefresh={onRefresh} refreshing={refreshing}>
      <Stack.Screen options={{ title: hw.subjectName }} />
      <Card>
        <T variant="label">
          {hw.className} · {hw.sectionName}
        </T>
        <T variant="heading">{hw.title}</T>
        {hw.description ? <T>{hw.description}</T> : null}
        <T variant="muted">{fmt(t.homework.due, { date: date(hw.dueDate) })}</T>
        {hw.attachmentLinks.map((f) => (
          <FileLink key={f.fileId} name={f.name} url={f.url} />
        ))}
      </Card>
      <T variant="heading">{fmt(t.setHw.handedIn, { n: ticked.size, total: hw.roster.length })}</T>
      {manage ? <T variant="small">{t.setHw.tickHint}</T> : null}
      <Card style={{ gap: 0, paddingVertical: space.xs }}>
        {byRoll(hw.roster).map((r, i) => {
          const on = ticked.has(r.enrollmentId);
          const online = r.submission?.source === 'online';
          return (
            <View key={r.enrollmentId} style={[styles.row, i > 0 && styles.divider]}>
              <Pressable
                onPress={manage && !online ? () => toggle(r.enrollmentId) : undefined}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on, disabled: !manage || online }}
                accessibilityLabel={r.name}
                style={styles.line}>
                <View style={[styles.box, on && styles.boxOn]}>{on ? <Text style={styles.tick}>✓</Text> : null}</View>
                <T style={{ flex: 1 }}>
                  {r.rollNo ? `${r.rollNo}. ` : ''}
                  {r.name}
                </T>
                {online ? <Badge label={t.setHw.online} tone="primary" /> : null}
                {r.submission?.late ? <Badge label={t.homework.late} tone="warning" /> : null}
                {r.submission?.grade ? <Badge label={r.submission.grade} tone="success" /> : null}
              </Pressable>
              {r.submission?.note ? <T variant="muted">“{r.submission.note}”</T> : null}
              {r.submission?.files.map((f) =>
                f.url ? <FileLink key={f.fileId} name={f.name} url={f.url} /> : null,
              )}
              {r.submission?.feedback ? <T variant="small">{`${t.homework.feedback}: ${r.submission.feedback}`}</T> : null}
            </View>
          );
        })}
      </Card>
      <ErrorLine text={save.error ? errorText(save.error, t.common.error, t.common.offline) : null} />
      {manage ? (
        <Button label={t.common.save} onPress={() => save.mutate()} loading={save.isPending} disabled={!changed} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { paddingVertical: space.sm, gap: space.xs },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 36 },
  box: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tick: { color: '#fff', fontWeight: '700' },
});
