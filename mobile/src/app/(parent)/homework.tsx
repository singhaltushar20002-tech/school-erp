import { useQuery } from '@tanstack/react-query';

import { FileLink } from '@/components/file-link';
import { Badge, Card, Empty, QueryView, Row, Screen, T } from '@/components/ui';
import { colors } from '@/constants/theme';
import { homeworkQuery, type PortalHomework } from '@/features/portal/api';
import { ChildHeader, useChild } from '@/features/portal/child-context';
import { HandIn } from '@/features/portal/hand-in';
import { fmt, useI18n } from '@/i18n';

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function HomeworkCard({ hw, studentId }: { hw: PortalHomework; studentId: string }) {
  const { t, date } = useI18n();
  const overdue = !hw.handedIn && hw.dueDate < today();
  const sub = hw.submission;
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="label">{hw.subjectName}</T>
        {hw.handedIn ? (
          <Badge label={sub?.late ? t.homework.late : t.homework.handedIn} tone={sub?.late ? 'warning' : 'success'} />
        ) : overdue ? (
          <Badge label={t.homework.overdue} tone="danger" />
        ) : (
          <Badge label={t.homework.notHandedIn} />
        )}
      </Row>
      <T variant="heading">{hw.title}</T>
      {hw.description ? <T>{hw.description}</T> : null}
      <T variant="muted">
        {fmt(t.homework.due, { date: date(hw.dueDate) })} · {fmt(t.homework.given, { date: date(hw.assignedOn) })}
      </T>
      {hw.attachmentLinks.length > 0 ? (
        <>
          <T variant="label">{t.homework.attachments}</T>
          {hw.attachmentLinks.map((f) => (
            <FileLink key={f.fileId} name={f.name} url={f.url} />
          ))}
        </>
      ) : null}
      {sub && sub.files.length > 0 ? (
        <>
          <T variant="label">{t.homework.yourWork}</T>
          {sub.files.map((f) => (
            <FileLink key={f.fileId} name={f.name} url={f.url} />
          ))}
        </>
      ) : null}
      {sub?.feedback || sub?.grade ? (
        <Card style={{ backgroundColor: colors.primarySoft, borderWidth: 0, padding: 12 }}>
          <T variant="label">{t.homework.feedback}</T>
          {sub.grade ? <T variant="heading">{fmt(t.homework.grade, { grade: sub.grade })}</T> : null}
          {sub.feedback ? <T>{sub.feedback}</T> : null}
        </Card>
      ) : null}
      {/* Online hand-in, again too, until the teacher has checked it. */}
      {!sub?.checkedAt && sub?.source !== 'teacher' ? <HandIn studentId={studentId} homework={hw} /> : null}
    </Card>
  );
}

export default function Homework() {
  const { t } = useI18n();
  const { child } = useChild();
  const query = useQuery(homeworkQuery(child.studentId));
  return (
    <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <ChildHeader title={t.homework.title} />
      <QueryView query={query}>
        {(list) =>
          list.length === 0 ? (
            <Empty text={t.homework.empty} />
          ) : (
            [...list]
              .sort((a, b) => Number(a.handedIn) - Number(b.handedIn) || b.dueDate.localeCompare(a.dueDate))
              .map((hw) => <HomeworkCard key={hw.id} hw={hw} studentId={child.studentId} />)
          )
        }
      </QueryView>
    </Screen>
  );
}
