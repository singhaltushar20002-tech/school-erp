import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card, Empty, QueryView, Screen, T } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { timetableQuery, type Day } from '@/features/portal/api';
import { ChildProvider, useChild } from '@/features/portal/child-context';
import { useI18n } from '@/i18n';

const ORDER: Day[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export default function TimetableScreen() {
  return (
    <ChildProvider>
      <Timetable />
    </ChildProvider>
  );
}

function Timetable() {
  const { t } = useI18n();
  const { child } = useChild();
  const query = useQuery(timetableQuery(child.studentId));
  const [picked, setPicked] = useState<Day | null>(null);
  return (
    <Screen edges={[]} onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <T variant="muted">{child.name}</T>
      <QueryView query={query}>
        {({ timetable: tt }) => {
          if (!tt || tt.slots.length === 0) return <Empty text={t.timetable.empty} />;
          const today = ORDER[new Date().getDay()];
          const day = picked ?? (tt.days.includes(today) ? today : tt.days[0]);
          const slots = tt.slots.filter((s) => s.dayOfWeek === day);
          return (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
                {tt.days.map((d) => (
                  <Pressable
                    key={d}
                    onPress={() => setPicked(d)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: d === day }}
                    style={[styles.chip, d === day && styles.chipOn]}>
                    <Text style={[styles.chipText, d === day && { color: '#fff' }]}>{t.timetable.days[d]}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <Card style={{ gap: 0, paddingVertical: space.sm }}>
                {tt.periods.map((p, i) => {
                  const slot = slots.find((s) => s.periodId === p.id);
                  return (
                    <View key={p.id} style={[styles.period, i > 0 && styles.divider]}>
                      <View style={{ width: 92 }}>
                        <T variant="small">{p.name}</T>
                        {p.startTime ? (
                          <T variant="small">
                            {p.startTime}–{p.endTime}
                          </T>
                        ) : null}
                      </View>
                      <View style={{ flex: 1 }}>
                        {slot ? (
                          <>
                            <T style={{ fontWeight: '600' }}>{slot.subjectName}</T>
                            <T variant="small">{slot.teacherName}</T>
                          </>
                        ) : (
                          <T variant="muted">{t.timetable.free}</T>
                        )}
                      </View>
                    </View>
                  );
                })}
              </Card>
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontWeight: '600', color: colors.text },
  period: { flexDirection: 'row', paddingVertical: space.md, gap: space.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
