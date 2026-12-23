import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Platform } from 'react-native';

import { Chips } from '@/components/controls';
import { Badge, Button, Card, Empty, ErrorLine, QueryView, Row, Screen, T, errorText } from '@/components/ui';
import type { Tone } from '@/constants/theme';
import { decideLeave, leavesQuery, usePermissions, type LeaveRequest, type LeaveStatus } from '@/features/staff/api';
import { fmt, useI18n } from '@/i18n';

const tone: Record<LeaveStatus, Tone> = { pending: 'warning', approved: 'success', rejected: 'danger', cancelled: 'neutral' };

export default function LeavesScreen() {
  const { t } = useI18n();
  const [status, setStatus] = useState<LeaveStatus | 'all'>('pending');
  const query = useQuery(leavesQuery(status));
  return (
    <Screen edges={[]} onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <Chips
        options={(['pending', 'approved', 'rejected', 'all'] as const).map((s) => ({ value: s, label: t.leaves.status[s] }))}
        value={status}
        onChange={setStatus}
      />
      <QueryView query={query}>
        {(list) =>
          list.length === 0 ? (
            <Empty text={status === 'pending' ? t.leaves.nonePending : t.leaves.none} />
          ) : (
            list.map((l) => <LeaveCard key={l.id} leave={l} />)
          )
        }
      </QueryView>
    </Screen>
  );
}

function LeaveCard({ leave }: { leave: LeaveRequest }) {
  const { t, date } = useI18n();
  const { can } = usePermissions();
  const queryClient = useQueryClient();
  const decide = useMutation({
    mutationFn: (d: 'approve' | 'reject') => decideLeave(leave.id, d),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['leaves'] });
      await queryClient.invalidateQueries({ queryKey: ['attendance'] });
    },
  });
  const confirmReject = () => {
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(t.leaves.rejectConfirm)) decide.mutate('reject');
      return;
    }
    Alert.alert(t.leaves.rejectConfirm, undefined, [
      { text: t.common.cancel, style: 'cancel' },
      { text: t.leaves.reject, style: 'destructive', onPress: () => decide.mutate('reject') },
    ]);
  };
  const s = leave.enrollment.section;
  const days = leave.fromDate === leave.toDate ? date(leave.fromDate) : `${date(leave.fromDate)} – ${date(leave.toDate)}`;
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="heading">{leave.student.fullName}</T>
        <Badge label={t.leaves.status[leave.status]} tone={tone[leave.status]} />
      </Row>
      <T variant="muted">
        {s.schoolClass.name} · {s.name}
        {leave.enrollment.rollNo ? ` · ${fmt(t.leaves.roll, { n: leave.enrollment.rollNo })}` : ''}
      </T>
      <T style={{ fontWeight: '600' }}>{days}</T>
      <T>{leave.reason}</T>
      {leave.decisionNote ? <T variant="small">{leave.decisionNote}</T> : null}
      <ErrorLine text={decide.error ? errorText(decide.error, t.common.error, t.common.offline) : null} />
      {leave.status === 'pending' && can('student_leaves:approve') ? (
        <Row style={{ flexWrap: 'nowrap' }}>
          <Button
            kind="secondary"
            label={t.leaves.reject}
            onPress={confirmReject}
            disabled={decide.isPending}
            style={{ flex: 1 }}
          />
          <Button
            label={t.leaves.approve}
            onPress={() => decide.mutate('approve')}
            loading={decide.isPending && decide.variables === 'approve'}
            style={{ flex: 1 }}
          />
        </Row>
      ) : null}
    </Card>
  );
}
