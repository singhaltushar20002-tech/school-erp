import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { FileLink } from '@/components/file-link';
import { Badge, Button, Card, Empty, ErrorLine, Field, QueryView, Row, Screen, T, errorText } from '@/components/ui';
import { colors, type Tone } from '@/constants/theme';
import { diaryQuery, signDiaryNote, type DiaryCategory, type PortalDiaryNote } from '@/features/portal/api';
import { ChildHeader, useChild } from '@/features/portal/child-context';
import { fmt, useI18n } from '@/i18n';

const categoryTone: Record<DiaryCategory, Tone> = {
  note: 'neutral',
  reminder: 'primary',
  event: 'primary',
  behaviour: 'warning',
  achievement: 'success',
  health: 'danger',
  other: 'neutral',
};

function DiaryCard({ note }: { note: PortalDiaryNote }) {
  const { t, date } = useI18n();
  const { child } = useChild();
  const queryClient = useQueryClient();
  const [reply, setReply] = useState('');
  const sign = useMutation({
    mutationFn: () => signDiaryNote(child.studentId, note.id, reply.trim() || undefined),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: diaryQuery(child.studentId).queryKey }),
  });
  const waiting = note.needsSignature && !note.seenAt;

  return (
    <Card style={waiting ? { borderColor: colors.primary, borderWidth: 1 } : undefined}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Badge label={t.diary.categories[note.category]} tone={categoryTone[note.category]} />
        <T variant="small">{date(note.entryDate)}</T>
      </Row>
      <T variant="heading">{note.title}</T>
      <T>{note.body}</T>
      <T variant="muted">{fmt(t.diary.by, { name: note.authorName })}</T>
      {note.files.map((f) => (
        <FileLink key={f.fileId} name={f.name} url={f.url} />
      ))}
      {note.seenAt ? (
        <>
          <Badge
            tone="success"
            label={
              note.signerName
                ? fmt(t.diary.seenBy, { name: note.signerName, date: date(note.seenAt) })
                : fmt(t.diary.seen, { date: date(note.seenAt) })
            }
          />
          {note.reply ? (
            <>
              <T variant="label">{t.diary.yourReply}</T>
              <T>{note.reply}</T>
            </>
          ) : null}
        </>
      ) : waiting ? (
        <>
          <T variant="label" style={{ color: colors.primary }}>
            {t.diary.needsSignature}
          </T>
          {note.allowReply ? (
            <Field
              label={t.diary.yourReply}
              placeholder={t.diary.replyPlaceholder}
              value={reply}
              onChangeText={setReply}
              multiline
              maxLength={2000}
            />
          ) : null}
          <ErrorLine text={sign.error ? errorText(sign.error, t.common.error, t.common.offline) : null} />
          <Button
            label={reply.trim() ? t.diary.send : t.diary.markSeen}
            onPress={() => sign.mutate()}
            loading={sign.isPending}
          />
        </>
      ) : null}
    </Card>
  );
}

export default function Diary() {
  const { t } = useI18n();
  const { child } = useChild();
  const query = useQuery(diaryQuery(child.studentId));
  return (
    <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <ChildHeader title={t.diary.title} />
      <QueryView query={query}>
        {(notes) =>
          notes.length === 0 ? (
            <Empty text={t.diary.empty} />
          ) : (
            notes.map((n) => <DiaryCard key={n.id} note={n} />)
          )
        }
      </QueryView>
    </Screen>
  );
}
