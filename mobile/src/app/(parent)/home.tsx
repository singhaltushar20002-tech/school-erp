import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Badge, Card, QueryView, Row, Screen, T } from '@/components/ui';
import { colors } from '@/constants/theme';
import { attendanceTone, dashboardQuery } from '@/features/portal/api';
import { ChildHeader, useChild } from '@/features/portal/child-context';
import { fmt, formatMoney, useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';

export default function Home() {
  const { t, date } = useI18n();
  const { session } = useAuth();
  const { child } = useChild();
  const query = useQuery(dashboardQuery(child.studentId));
  const firstName = session?.user.name?.split(' ')[0] ?? '';

  return (
    <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <ChildHeader title={fmt(t.home.hello, { name: firstName })} />
      <QueryView query={query}>
        {(d) => (
          <>
            <Card onPress={() => router.push('/attendance')} accessibilityLabel={t.home.seeAttendance}>
              <T variant="label">{t.home.today}</T>
              {d.attendance.today ? (
                <Badge
                  label={
                    t.attendance[d.attendance.today.countsAs] ?? d.attendance.today.label
                  }
                  tone={attendanceTone[d.attendance.today.countsAs]}
                />
              ) : (
                <T variant="muted">{t.home.notTaken}</T>
              )}
              <T variant="label" style={{ marginTop: 8 }}>
                {t.home.session}
              </T>
              {d.attendance.session && d.attendance.session.days > 0 ? (
                <>
                  <T variant="heading">
                    {fmt(t.home.percent, {
                      pct: Math.round(d.attendance.session.percentage ?? 0),
                    })}
                  </T>
                  <T variant="muted">
                    {fmt(t.home.days, {
                      present: d.attendance.session.present,
                      days: d.attendance.session.days,
                    })}
                  </T>
                </>
              ) : (
                <T variant="muted">{t.home.noSession}</T>
              )}
              <T variant="small" style={{ color: colors.primary }}>
                {t.home.seeAttendance} ›
              </T>
            </Card>

            <View style={styles.links}>
              {(
                [
                  ['/quizzes', '📝', t.quiz.title],
                  ['/results', '🏅', t.results.title],
                  ['/timetable', '🗓️', t.timetable.title],
                  ['/olympiads', '🏆', t.olympiads.title],
                ] as const
              ).map(([href, icon, label]) => (
                <Card key={href} style={styles.link} onPress={() => router.push(href)} accessibilityLabel={label}>
                  <Text style={styles.linkIcon}>{icon}</Text>
                  <T style={{ fontWeight: '600', textAlign: 'center' }} numberOfLines={1}>
                    {label}
                  </T>
                </Card>
              ))}
            </View>

            <Card onPress={() => router.push('/fees')} accessibilityLabel={t.home.seeFees}>
              <T variant="label">{t.home.dues}</T>
              {d.dues.outstanding > 0 ? (
                <>
                  <T variant="title">{formatMoney(d.dues.outstanding)}</T>
                  {d.dues.nextDueDate ? (
                    <T variant="muted">
                      {fmt(t.home.nextDue, {
                        amount: formatMoney(d.dues.nextDueAmount),
                        date: date(d.dues.nextDueDate),
                      })}
                    </T>
                  ) : null}
                </>
              ) : (
                <T variant="muted">{t.home.noDues}</T>
              )}
            </Card>

            <Card>
              <T variant="label">{t.home.exams}</T>
              {d.upcomingExams.length === 0 ? (
                <T variant="muted">{t.home.noExams}</T>
              ) : (
                d.upcomingExams.map((e) => (
                  <Row key={e.id} style={{ justifyContent: 'space-between' }}>
                    <T style={{ flexShrink: 1 }}>{e.name}</T>
                    {e.startDate ? (
                      <T variant="muted">
                        {e.endDate && e.endDate !== e.startDate
                          ? fmt(t.home.examDates, { from: date(e.startDate), to: date(e.endDate) })
                          : date(e.startDate)}
                      </T>
                    ) : null}
                  </Row>
                ))
              )}
            </Card>

            <Card onPress={() => router.push('/notices')} accessibilityLabel={t.tabs.notices}>
              <T variant="label">{t.home.notices}</T>
              {d.notices.length === 0 ? (
                <T variant="muted">{t.home.noNotices}</T>
              ) : (
                d.notices.slice(0, 3).map((n) => (
                  <Row key={n.id} style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                    <T numberOfLines={1} style={{ flexShrink: 1, fontWeight: n.read ? '400' : '600' }}>
                      {n.title}
                    </T>
                    <T variant="small" style={{ flexShrink: 0 }}>
                      {date(n.publishAt)}
                    </T>
                  </Row>
                ))
              )}
            </Card>
          </>
        )}
      </QueryView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  link: { flexBasis: '47%', flexGrow: 1, alignItems: 'center', paddingVertical: 14 },
  linkIcon: { fontSize: 26 },
});
