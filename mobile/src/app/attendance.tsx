import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Badge, Card, Empty, QueryView, Row, Screen, T } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { attendanceQuery, attendanceTone } from '@/features/portal/api';
import { ChildProvider, useChild } from '@/features/portal/child-context';
import { fmt, useI18n } from '@/i18n';

function thisMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function shift(month: string, by: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function AttendanceScreen() {
  return (
    <ChildProvider>
      <AttendanceMonth />
    </ChildProvider>
  );
}

function AttendanceMonth() {
  const { t, date, month: monthName } = useI18n();
  const { child } = useChild();
  const [month, setMonth] = useState(thisMonth);
  const query = useQuery(attendanceQuery(child.studentId, month));
  const atLatest = month >= thisMonth();

  return (
    <Screen edges={[]} onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <T variant="muted">{child.name}</T>
      <Row style={{ justifyContent: 'space-between' }}>
        <Pressable
          onPress={() => setMonth((m) => shift(m, -1))}
          accessibilityRole="button"
          accessibilityLabel={monthName(shift(month, -1))}
          hitSlop={12}>
          <Text style={styles.arrow}>‹</Text>
        </Pressable>
        <T variant="heading">{monthName(month)}</T>
        <Pressable
          onPress={() => setMonth((m) => shift(m, 1))}
          disabled={atLatest}
          accessibilityRole="button"
          accessibilityLabel={monthName(shift(month, 1))}
          accessibilityState={{ disabled: atLatest }}
          hitSlop={12}>
          <Text style={[styles.arrow, atLatest && { opacity: 0.25 }]}>›</Text>
        </Pressable>
      </Row>
      <QueryView query={query}>
        {(data) => {
          if (data.days.length === 0) return <Empty text={t.attendance.noRecords} />;
          const count = (k: string) => data.days.filter((d) => d.countsAs === k).length;
          const days = [...data.days].sort((a, b) => b.date.localeCompare(a.date));
          return (
            <>
              <T variant="muted">
                {fmt(t.attendance.summary, {
                  present: count('present'),
                  absent: count('absent'),
                  late: count('late'),
                })}
              </T>
              <Card style={{ gap: 0, paddingVertical: space.sm }}>
                {days.map((d, i) => (
                  <Row
                    key={d.date}
                    style={[styles.day, i > 0 && styles.divider, { justifyContent: 'space-between' }]}>
                    <T>{date(d.date)}</T>
                    <Badge label={t.attendance[d.countsAs] ?? d.label} tone={attendanceTone[d.countsAs]} />
                  </Row>
                ))}
              </Card>
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  arrow: { fontSize: 32, color: colors.primary, paddingHorizontal: space.md },
  day: { paddingVertical: space.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
});
