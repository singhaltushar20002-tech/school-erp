import { router } from 'expo-router';

import { Badge, Card, Row, T } from '@/components/ui';
import type { Tone } from '@/constants/theme';
import { fmt, useI18n } from '@/i18n';

import type { RegisterState, SectionDay } from './api';

const tone: Record<RegisterState, Tone> = { submitted: 'success', pending: 'warning', holiday: 'neutral' };

/** A section's register for a day; opens the roll call. */
export function SectionRow({ row, date }: { row: SectionDay; date: string }) {
  const { t, locale } = useI18n();
  const open = () =>
    router.push({ pathname: '/roll-call/[sectionId]', params: { sectionId: row.sectionId, date } });
  return (
    <Card
      onPress={row.status === 'holiday' ? undefined : open}
      accessibilityLabel={`${row.className} ${row.sectionName}`}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="heading">
          {row.className} · {row.sectionName}
        </T>
        <Badge label={t.roll.state[row.status]} tone={tone[row.status]} />
      </Row>
      {row.status === 'holiday' && row.holiday ? <T variant="muted">{row.holiday}</T> : null}
      {row.status === 'submitted' && row.submittedAt ? (
        <T variant="muted">
          {fmt(t.roll.takenAt, {
            time: new Date(row.submittedAt).toLocaleTimeString(locale === 'hi' ? 'hi-IN' : 'en-IN', {
              hour: 'numeric',
              minute: '2-digit',
            }),
          })}
        </T>
      ) : null}
      {row.status === 'pending' ? <T style={{ fontWeight: '600' }}>{t.roll.take} ›</T> : null}
    </Card>
  );
}
