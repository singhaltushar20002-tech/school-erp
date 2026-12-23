import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';

import { Badge, Card, Empty, QueryView, Row, Screen, T } from '@/components/ui';
import type { Tone } from '@/constants/theme';
import { quizzesQuery, type PortalQuiz, type QuizState } from '@/features/portal/api';
import { ChildProvider, useChild } from '@/features/portal/child-context';
import { fmt, useI18n } from '@/i18n';

const stateTone: Record<QuizState, Tone> = {
  upcoming: 'neutral',
  open: 'primary',
  in_progress: 'warning',
  missed: 'danger',
  submitted: 'success',
  graded: 'success',
};

export default function QuizzesScreen() {
  return (
    <ChildProvider>
      <Quizzes />
    </ChildProvider>
  );
}

function Quizzes() {
  const { t } = useI18n();
  const { child } = useChild();
  const query = useQuery(quizzesQuery(child.studentId));
  return (
    <Screen edges={[]} onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <T variant="muted">{child.name}</T>
      <QueryView query={query}>
        {(list) =>
          list.length === 0 ? (
            <Empty text={t.quiz.empty} />
          ) : (
            list.map((q) => <QuizCard key={q.id} quiz={q} />)
          )
        }
      </QueryView>
    </Screen>
  );
}

function QuizCard({ quiz }: { quiz: PortalQuiz }) {
  const { t, date } = useI18n();
  const canTake = quiz.state === 'open' || quiz.state === 'in_progress';
  const hasResult = quiz.state === 'submitted' || quiz.state === 'graded';
  const go = canTake
    ? () => router.push({ pathname: '/quiz/[id]', params: { id: quiz.id, mode: 'take' } })
    : hasResult
      ? () => router.push({ pathname: '/quiz/[id]', params: { id: quiz.id, mode: 'result' } })
      : undefined;
  return (
    <Card onPress={go} accessibilityLabel={quiz.title}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T variant="label">
          {quiz.subjectName} · {t.quiz.kind[quiz.kind]}
        </T>
        <Badge label={t.quiz.state[quiz.state]} tone={stateTone[quiz.state]} />
      </Row>
      <T variant="heading">{quiz.title}</T>
      <T variant="muted">
        {fmt(t.quiz.window, { from: date(quiz.opensAt), to: date(quiz.closesAt) })}
        {quiz.timeLimitMinutes ? ` · ${fmt(t.quiz.minutes, { n: quiz.timeLimitMinutes })}` : ''}
      </T>
      {quiz.state === 'graded' && quiz.score !== null ? (
        <T variant="heading">{fmt(t.quiz.score, { score: quiz.score, total: quiz.totalMarks })}</T>
      ) : null}
      {canTake ? (
        <T style={{ fontWeight: '600' }}>
          {quiz.state === 'open' ? t.quiz.start : t.quiz.resume} ›
        </T>
      ) : null}
    </Card>
  );
}
