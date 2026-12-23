import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import { Empty, QueryView, Row, Screen, T } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { submissionStatusQuery, usePermissions } from '@/features/staff/api';
import { StaffHeader } from '@/features/staff/header';
import { SectionRow } from '@/features/staff/section-row';
import { useI18n } from '@/i18n';
import { addDays, isoDate } from '@/lib/dates';

export default function StaffAttendance() {
  const { t, date } = useI18n();
  const { can } = usePermissions();
  const today = isoDate();
  const [day, setDay] = useState(today);
  const query = useQuery({ ...submissionStatusQuery(day), enabled: can('attendance:read') });

  if (!can('attendance:read')) {
    return (
      <Screen>
        <StaffHeader title={t.staffTabs.attendance} />
        <Empty text={t.common.noAccess} />
      </Screen>
    );
  }
  return (
    <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <StaffHeader title={t.staffTabs.attendance} />
      <Row style={{ justifyContent: 'space-between' }}>
        <Pressable onPress={() => setDay((d) => addDays(d, -1))} accessibilityRole="button" accessibilityLabel={date(addDays(day, -1))} hitSlop={12}>
          <Text style={{ fontSize: 30, color: colors.primary, paddingHorizontal: space.md }}>‹</Text>
        </Pressable>
        <T variant="heading">{day === today ? `${t.home.today} · ${date(day)}` : date(day)}</T>
        <Pressable
          onPress={() => setDay((d) => addDays(d, 1))}
          disabled={day >= today}
          accessibilityRole="button"
          accessibilityLabel={date(addDays(day, 1))}
          hitSlop={12}>
          <Text style={{ fontSize: 30, color: colors.primary, paddingHorizontal: space.md, opacity: day >= today ? 0.25 : 1 }}>›</Text>
        </Pressable>
      </Row>
      <QueryView query={query}>
        {(d) =>
          d.weekend ? (
            <Empty text={t.roll.weekend} />
          ) : d.rows.length === 0 ? (
            <Empty text={t.today.noClasses} />
          ) : (
            d.rows.map((r) => <SectionRow key={r.sectionId} row={r} date={day} />)
          )
        }
      </QueryView>
    </Screen>
  );
}
