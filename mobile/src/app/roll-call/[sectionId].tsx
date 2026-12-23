import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge, Button, Card, ErrorLine, Field, QueryView, Row, Screen, T, errorText } from '@/components/ui';
import { colors, radius, space, toneColors, type Tone } from '@/constants/theme';
import {
  ATTENDANCE_CODES,
  byRoll,
  rosterQuery,
  saveAttendance,
  type AttendanceCode,
  type Roster,
} from '@/features/staff/api';
import { fmt, useI18n } from '@/i18n';
import { isoDate } from '@/lib/dates';

const codeTone: Record<AttendanceCode, Tone> = { present: 'success', absent: 'danger', late: 'warning', leave: 'primary' };

const asCode = (s: string): AttendanceCode =>
  (ATTENDANCE_CODES as readonly string[]).includes(s) ? (s as AttendanceCode) : 'present';

export default function RollCallScreen() {
  const { sectionId, date } = useLocalSearchParams<{ sectionId: string; date?: string }>();
  const day = date ?? isoDate();
  const query = useQuery(rosterQuery(sectionId, day));
  return (
    <QueryView query={query}>
      {(roster) => <RollCall key={`${roster.register?.submittedAt ?? 'new'}`} roster={roster} day={day} />}
    </QueryView>
  );
}

function RollCall({ roster, day }: { roster: Roster; day: string }) {
  const { t, date } = useI18n();
  const queryClient = useQueryClient();
  const students = byRoll(roster.students.filter((s) => s.active));
  const initial = Object.fromEntries(students.map((s) => [s.enrollmentId, asCode(s.onLeave && !s.recorded ? 'leave' : s.status)]));
  const [marks, setMarks] = useState<Record<string, AttendanceCode>>(initial);
  const [reason, setReason] = useState('');
  const taken = roster.register?.submittedAt != null;
  const changedRecorded = taken && students.some((s) => s.recorded && marks[s.enrollmentId] !== asCode(s.status));

  const save = useMutation({
    mutationFn: () =>
      saveAttendance(
        roster.section.id,
        day,
        students.map((s) => ({ enrollmentId: s.enrollmentId, status: marks[s.enrollmentId] })),
        changedRecorded ? reason.trim() : undefined,
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['attendance'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboards'] });
      Alert.alert(t.roll.saved);
      router.back();
    },
  });

  const count = (c: AttendanceCode) => students.filter((s) => marks[s.enrollmentId] === c).length;
  const title = `${roster.section.className} · ${roster.section.name}`;

  if (roster.dayOff) {
    return (
      <Screen edges={[]}>
        <Stack.Screen options={{ title }} />
        <Card>
          <T>{fmt(t.roll.dayOff, { reason: roster.dayOff })}</T>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen edges={[]}>
      <Stack.Screen options={{ title }} />
      <Card style={{ gap: space.xs }}>
        <T variant="muted">{date(day)}</T>
        <Row>
          {ATTENDANCE_CODES.map((c) => (
            <Badge key={c} label={`${t.attendance[c]} ${count(c)}`} tone={codeTone[c]} />
          ))}
        </Row>
        {taken ? <T variant="small">{t.roll.alreadyTaken}</T> : null}
        {roster.locked ? <T variant="small" style={{ color: colors.warning }}>{t.roll.locked}</T> : null}
      </Card>
      <Button
        kind="secondary"
        label={t.roll.allPresent}
        onPress={() => setMarks(Object.fromEntries(students.map((s) => [s.enrollmentId, s.onLeave ? 'leave' : 'present'])))}
      />
      <Card style={{ gap: 0, paddingVertical: space.xs }}>
        {students.map((s, i) => (
          <View key={s.enrollmentId} style={[styles.student, i > 0 && styles.divider]}>
            <T style={{ fontWeight: '600' }}>
              {s.rollNo ? `${s.rollNo}. ` : ''}
              {s.name}
              {s.onLeave ? ` · ${t.roll.onLeave}` : ''}
            </T>
            <View style={styles.codes} accessibilityRole="radiogroup" accessibilityLabel={s.name}>
              {ATTENDANCE_CODES.map((c) => {
                const on = marks[s.enrollmentId] === c;
                const tc = toneColors[codeTone[c]];
                return (
                  <Pressable
                    key={c}
                    onPress={() => setMarks((m) => ({ ...m, [s.enrollmentId]: c }))}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={t.attendance[c]}
                    style={[styles.code, on && { backgroundColor: tc.fg, borderColor: tc.fg }]}>
                    <Text style={[styles.codeText, on && { color: '#fff' }]}>{t.roll.short[c]}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}
      </Card>
      {changedRecorded ? (
        <Field label={t.roll.reason} placeholder={t.roll.reasonPlaceholder} value={reason} onChangeText={setReason} />
      ) : null}
      <ErrorLine text={save.error ? errorText(save.error, t.common.error, t.common.offline) : null} />
      <Button
        label={fmt(t.roll.save, { n: students.length })}
        onPress={() => save.mutate()}
        loading={save.isPending}
        disabled={changedRecorded && !reason.trim()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  student: { paddingVertical: space.md, gap: space.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  codes: { flexDirection: 'row', gap: space.sm },
  code: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeText: { fontWeight: '700', color: colors.text },
});
