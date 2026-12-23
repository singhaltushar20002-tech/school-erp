import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { Badge, Card, Empty, QueryView, Row, Screen, T } from '@/components/ui';
import { colors } from '@/constants/theme';
import {
  adminDashboardQuery,
  submissionStatusQuery,
  teacherDashboardQuery,
  usePermissions,
  type AdminDashboard,
} from '@/features/staff/api';
import { StaffHeader } from '@/features/staff/header';
import { SectionRow } from '@/features/staff/section-row';
import { fmt, formatMoney, useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { isoDate } from '@/lib/dates';

export default function StaffToday() {
  const { t, date } = useI18n();
  const { session } = useAuth();
  const { can, ready } = usePermissions();
  const admin = can('dashboard_admin:read');
  const teacher = can('dashboard_teacher:read') && !admin;
  const adminQ = useQuery({ ...adminDashboardQuery(), enabled: ready && admin });
  const teacherQ = useQuery({ ...teacherDashboardQuery(), enabled: ready && teacher });
  // Registers come live (the dashboard is cached for a minute on the server).
  const registers = useQuery({ ...submissionStatusQuery(isoDate()), enabled: ready && teacher });
  const first = session?.user.name?.split(' ')[0] ?? '';
  const refreshing = adminQ.isRefetching || teacherQ.isRefetching;

  return (
    <Screen
      onRefresh={() => {
        if (admin) void adminQ.refetch();
        if (teacher) {
          void teacherQ.refetch();
          void registers.refetch();
        }
      }}
      refreshing={refreshing}>
      <StaffHeader title={fmt(t.home.hello, { name: first })} subtitle={date(new Date().toISOString())} />
      {admin ? <QueryView query={adminQ}>{(d) => <SchoolOverview d={d} />}</QueryView> : null}
      {teacher ? (
        <QueryView query={teacherQ}>
          {(d) => (
            <>
              <T variant="heading">{t.today.myClasses}</T>
              {(registers.data?.rows ?? d.sections).length === 0 ? (
                <Empty text={t.today.noClasses} />
              ) : (
                (registers.data?.rows ?? d.sections).map((s) => <SectionRow key={s.sectionId} row={s} date={d.date} />)
              )}
              {d.pendingMarkSheets.length > 0 ? (
                <Card>
                  <T variant="label">{t.today.markSheets}</T>
                  {d.pendingMarkSheets.map((m) => (
                    <T key={m.id}>
                      {m.subjectName} · {m.sectionName}
                    </T>
                  ))}
                  <T variant="small">{t.today.markSheetsHint}</T>
                </Card>
              ) : null}
            </>
          )}
        </QueryView>
      ) : null}
      {ready && !admin && !teacher ? <Empty text={t.today.nothing} /> : null}
    </Screen>
  );
}

function SchoolOverview({ d }: { d: AdminDashboard }) {
  const { t, date } = useI18n();
  const a = d.attendanceToday;
  return (
    <>
      <Card onPress={() => router.push('/staff/attendance')} accessibilityLabel={t.today.attendance}>
        <T variant="label">{t.today.attendance}</T>
        {a && a.submitted > 0 ? (
          <>
            <T variant="title">{fmt(t.home.percent, { pct: Math.round(a.percentage ?? 0) })}</T>
            <T variant="muted">
              {fmt(t.today.registers, { submitted: a.submitted, sections: a.sections })} ·{' '}
              {fmt(t.today.absent, { n: a.absent })}
            </T>
          </>
        ) : (
          <T variant="muted">{a ? fmt(t.today.registers, { submitted: 0, sections: a.sections }) : t.today.noSession}</T>
        )}
      </Card>
      <Row style={{ flexWrap: 'nowrap', alignItems: 'stretch' }}>
        <Card style={{ flex: 1 }}>
          <T variant="label">{t.today.collectedToday}</T>
          <T variant="heading">{formatMoney(d.collection.today.total)}</T>
          <T variant="small">{fmt(t.today.payments, { n: d.collection.today.payments })}</T>
        </Card>
        <Card style={{ flex: 1 }}>
          <T variant="label">{t.today.thisMonth}</T>
          <T variant="heading">{formatMoney(d.collection.monthToDate.total)}</T>
          <T variant="small">{fmt(t.today.payments, { n: d.collection.monthToDate.payments })}</T>
        </Card>
      </Row>
      <Card>
        <T variant="label">{t.today.dues}</T>
        <T variant="title" style={{ color: colors.danger }}>
          {formatMoney(d.dues.outstanding)}
        </T>
        <T variant="muted">
          {fmt(t.today.dueStudents, { n: d.dues.students })}
          {d.defaulters ? ` · ${fmt(t.today.over60, { n: d.defaulters.over60 })}` : ''}
        </T>
      </Card>
      <Row style={{ flexWrap: 'nowrap', alignItems: 'stretch' }}>
        <Card style={{ flex: 1 }}>
          <T variant="label">{t.today.students}</T>
          <T variant="heading">{d.enrollment.total}</T>
          {d.admissions ? <T variant="small">{fmt(t.today.admitted, { n: d.admissions.count })}</T> : null}
        </Card>
        <Card style={{ flex: 1 }}>
          <T variant="label">{t.today.staff}</T>
          <T variant="heading">{d.staff.active}</T>
        </Card>
      </Row>
      {d.absentToday && d.absentToday.count > 0 ? (
        <Card>
          <T variant="label">{fmt(t.today.absentList, { n: d.absentToday.count })}</T>
          {d.absentToday.students.slice(0, 8).map((s) => (
            <Row key={s.studentId} style={{ justifyContent: 'space-between' }}>
              <T>{s.name}</T>
              <T variant="muted">
                {s.className} · {s.sectionName}
              </T>
            </Row>
          ))}
        </Card>
      ) : null}
      {d.upcoming.length > 0 ? (
        <Card>
          <T variant="label">{t.today.upcoming}</T>
          {d.upcoming.slice(0, 5).map((u, i) => (
            <Row key={i} style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
              <T style={{ flexShrink: 1 }}>{u.title}</T>
              <Badge label={date(u.date)} tone={u.kind === 'exam' ? 'primary' : 'neutral'} />
            </Row>
          ))}
        </Card>
      ) : null}
    </>
  );
}
