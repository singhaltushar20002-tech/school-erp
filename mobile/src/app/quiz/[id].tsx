import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge, Button, Card, ErrorLine, Field, Loading, QueryView, Row, Screen, T, errorText } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import {
  quizPaperQuery,
  quizResultQuery,
  quizzesQuery,
  saveQuizAnswers,
  startQuiz,
  submitQuiz,
  type QuizAnswer,
  type QuizPaper,
  type QuizQuestion,
  type QuizResult,
} from '@/features/portal/api';
import { ChildProvider, useChild } from '@/features/portal/child-context';
import { fmt, useI18n } from '@/i18n';
import { ApiError } from '@/lib/api';

export default function QuizScreen() {
  return (
    <ChildProvider>
      <Quiz />
    </ChildProvider>
  );
}

function Quiz() {
  const { t } = useI18n();
  const { id, mode } = useLocalSearchParams<{ id: string; mode?: string }>();
  const { child } = useChild();
  const list = useQuery(quizzesQuery(child.studentId));
  const quiz = list.data?.find((q) => q.id === id);
  const [paper, setPaper] = useState<QuizPaper | null>(null);
  const [showResult, setShowResult] = useState(mode === 'result');

  const title = quiz?.title ?? t.quiz.title;

  if (showResult) {
    return (
      <>
        <Stack.Screen options={{ title }} />
        <Result studentId={child.studentId} quizId={id} />
      </>
    );
  }
  if (paper) {
    return (
      <>
        <Stack.Screen options={{ title, gestureEnabled: false }} />
        <TakeQuiz studentId={child.studentId} paper={paper} onDone={() => setShowResult(true)} />
      </>
    );
  }
  if (!quiz) return <Loading />;
  return (
    <>
      <Stack.Screen options={{ title }} />
      {quiz.state === 'in_progress' ? (
        <Resume studentId={child.studentId} quizId={id} onPaper={setPaper} />
      ) : (
        <Intro studentId={child.studentId} quizId={id} onPaper={setPaper} />
      )}
    </>
  );
}

function Intro({
  studentId,
  quizId,
  onPaper,
}: {
  studentId: string;
  quizId: string;
  onPaper: (p: QuizPaper) => void;
}) {
  const { t, date } = useI18n();
  const quiz = useQuery(quizzesQuery(studentId)).data?.find((q) => q.id === quizId);
  const start = useMutation({ mutationFn: () => startQuiz(studentId, quizId), onSuccess: onPaper });
  if (!quiz) return null;
  return (
    <Screen edges={[]}>
      <Card>
        <T variant="label">
          {quiz.subjectName} · {t.quiz.kind[quiz.kind]}
        </T>
        <T variant="title">{quiz.title}</T>
        <T>{fmt(t.quiz.marks, { n: quiz.totalMarks })}</T>
        <T variant="muted">{fmt(t.quiz.closes, { date: date(quiz.closesAt) })}</T>
        {quiz.timeLimitMinutes ? (
          <T style={{ fontWeight: '600' }}>{fmt(t.quiz.timerNote, { n: quiz.timeLimitMinutes })}</T>
        ) : null}
      </Card>
      <ErrorLine text={start.error ? errorText(start.error, t.common.error, t.common.offline) : null} />
      <Button label={t.quiz.start} onPress={() => start.mutate()} loading={start.isPending} />
    </Screen>
  );
}

function Resume({
  studentId,
  quizId,
  onPaper,
}: {
  studentId: string;
  quizId: string;
  onPaper: (p: QuizPaper) => void;
}) {
  const query = useQuery(quizPaperQuery(studentId, quizId));
  useEffect(() => {
    if (query.data) onPaper(query.data);
  }, [query.data, onPaper]);
  return (
    <Screen edges={[]}>
      <QueryView query={query}>{() => <Loading />}</QueryView>
    </Screen>
  );
}

function TakeQuiz({ studentId, paper, onDone }: { studentId: string; paper: QuizPaper; onDone: () => void }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [answers, setAnswers] = useState<Record<string, QuizAnswer | null>>(paper.answers);
  const [dirty, setDirty] = useState(false);
  const [skew] = useState(() => new Date(paper.serverNow).getTime() - Date.now());
  const [now, setNow] = useState(() => Date.now());
  const submitted = useRef(false);
  const left = Math.max(0, new Date(paper.deadlineAt).getTime() - (now + skew));
  const untimed = left > 24 * 3_600_000;

  const refresh = () => queryClient.invalidateQueries({ queryKey: quizzesQuery(studentId).queryKey });

  const save = useMutation({
    mutationFn: (a: Record<string, QuizAnswer | null>) => saveQuizAnswers(studentId, paper.attemptId, a),
    onSuccess: () => setDirty(false),
  });
  const submit = useMutation({
    mutationFn: () => submitQuiz(studentId, paper.attemptId, answers),
    onSuccess: async () => {
      await refresh();
      onDone();
    },
    onError: async (err) => {
      submitted.current = false;
      if (err instanceof ApiError && (err.code === 'QUIZ_SUBMITTED' || err.code === 'QUIZ_TIME_UP')) {
        await refresh();
        onDone();
      }
    },
  });

  // Saves a moment after the last change.
  useEffect(() => {
    if (!dirty) return;
    const timer = setTimeout(() => save.mutate(answers), 1500);
    return () => clearTimeout(timer);
  }, [answers, dirty]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Time up: hand it in as it is.
  useEffect(() => {
    if (left === 0 && !submitted.current) {
      submitted.current = true;
      submit.mutate();
    }
  }, [left]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (id: string, value: QuizAnswer | null) => {
    setAnswers((a) => ({ ...a, [id]: value }));
    setDirty(true);
  };
  const answered = paper.questions.filter((q) => {
    const v = answers[q.id];
    return v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && v.length === 0);
  }).length;

  function confirmSubmit() {
    const blank = paper.questions.length - answered;
    Alert.alert(t.quiz.submitConfirm, blank > 0 ? fmt(t.quiz.blankWarning, { n: blank }) : undefined, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: t.quiz.submit,
        onPress: () => {
          submitted.current = true;
          submit.mutate();
        },
      },
    ]);
  }

  const mins = Math.floor(left / 60_000);
  const secs = Math.floor((left % 60_000) / 1000);

  return (
    <Screen edges={[]}>
      <Card style={styles.status}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="muted">{fmt(t.quiz.answered, { n: answered, total: paper.questions.length })}</T>
          {untimed ? null : (
            <Badge
              label={`${mins}:${String(secs).padStart(2, '0')}`}
              tone={left < 60_000 ? 'danger' : left < 5 * 60_000 ? 'warning' : 'primary'}
            />
          )}
        </Row>
        <T variant="small">{save.isPending ? t.quiz.saving : dirty ? '' : t.quiz.saved}</T>
      </Card>
      {paper.instructions ? <T variant="muted">{paper.instructions}</T> : null}
      {paper.questions.map((q, i) => (
        <Card key={q.id}>
          <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap', alignItems: 'flex-start' }}>
            <T style={{ flexShrink: 1, fontWeight: '600' }}>
              {i + 1}. {q.text}
            </T>
            <T variant="small">{fmt(t.quiz.marksShort, { n: q.marks })}</T>
          </Row>
          <AnswerInput question={q} value={answers[q.id] ?? null} onChange={(v) => set(q.id, v)} />
        </Card>
      ))}
      <ErrorLine text={submit.error ? errorText(submit.error, t.common.error, t.common.offline) : null} />
      <Button label={t.quiz.submit} onPress={confirmSubmit} loading={submit.isPending} />
    </Screen>
  );
}

function Choice({ on, label, onPress, radio }: { on: boolean; label: string; onPress: () => void; radio: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={radio ? 'radio' : 'checkbox'}
      accessibilityState={radio ? { selected: on } : { checked: on }}
      style={[styles.choice, on && styles.choiceOn]}>
      <View style={[styles.mark, radio && styles.markRadio, on && styles.markOn]} />
      <Text style={styles.choiceText}>{label}</Text>
    </Pressable>
  );
}

function AnswerInput({
  question: q,
  value,
  onChange,
}: {
  question: QuizQuestion;
  value: QuizAnswer | null;
  onChange: (v: QuizAnswer | null) => void;
}) {
  const { t } = useI18n();
  const picked = new Set(Array.isArray(value) ? value : []);
  const [numberText, setNumberText] = useState(typeof value === 'number' ? String(value) : '');
  switch (q.type) {
    case 'single':
    case 'multiple':
      return (
        <View style={{ gap: space.sm }}>
          {q.type === 'multiple' ? <T variant="small">{t.quiz.pickAll}</T> : null}
          {q.options.map((o) => (
            <Choice
              key={o.id}
              radio={q.type === 'single'}
              on={picked.has(o.id)}
              label={`${o.id}. ${o.text}`}
              onPress={() => {
                if (q.type === 'single') return onChange([o.id]);
                const next = new Set(picked);
                if (next.has(o.id)) next.delete(o.id);
                else next.add(o.id);
                onChange([...next]);
              }}
            />
          ))}
        </View>
      );
    case 'true_false':
      return (
        <View style={{ gap: space.sm }}>
          {[true, false].map((v) => (
            <Choice
              key={String(v)}
              radio
              on={value === v}
              label={v ? t.quiz.true : t.quiz.false}
              onPress={() => onChange(v)}
            />
          ))}
        </View>
      );
    case 'number':
      return (
        <Field
          label={t.quiz.yourAnswer}
          keyboardType="decimal-pad"
          value={numberText}
          onChangeText={(text) => {
            setNumberText(text);
            const n = Number(text.replace(',', '.'));
            if (text.trim() === '') onChange(null);
            else if (Number.isFinite(n)) onChange(n);
          }}
        />
      );
    case 'short':
      return (
        <Field
          label={t.quiz.yourAnswer}
          value={typeof value === 'string' ? value : ''}
          onChangeText={(text) => onChange(text)}
          multiline
          maxLength={2000}
        />
      );
  }
}

function Result({ studentId, quizId }: { studentId: string; quizId: string }) {
  const query = useQuery(quizResultQuery(studentId, quizId));
  return (
    <Screen edges={[]} onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <QueryView query={query}>{(r) => <ResultView result={r} />}</QueryView>
    </Screen>
  );
}

function ResultView({ result: r }: { result: QuizResult }) {
  const { t, date } = useI18n();
  const show = (v: QuizAnswer | null | undefined, q?: QuizQuestion) => {
    if (v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) return t.quiz.blank;
    if (Array.isArray(v)) {
      return v
        .map((id) => {
          const o = q?.options.find((x) => x.id === id);
          return o ? `${o.id}. ${o.text}` : id;
        })
        .join(', ');
    }
    if (typeof v === 'boolean') return v ? t.quiz.true : t.quiz.false;
    return String(v);
  };
  return (
    <>
      <Card>
        <T variant="title">{r.title}</T>
        {r.status === 'graded' && r.score !== null ? (
          <T variant="heading">{fmt(t.quiz.score, { score: r.score, total: r.totalMarks })}</T>
        ) : (
          <T variant="muted">{t.quiz.awaitingMarks}</T>
        )}
        {r.submittedAt ? <T variant="small">{fmt(t.quiz.submittedOn, { date: date(r.submittedAt) })}</T> : null}
      </Card>
      {r.questions.map((q, i) => {
        const key = q.answerKey;
        const right =
          !key
            ? null
            : q.type === 'single' || q.type === 'multiple'
              ? show(key.optionIds ?? [], q)
              : q.type === 'true_false'
                ? show(key.truth ?? null)
                : q.type === 'number'
                  ? String(key.value)
                  : (key.accepted ?? []).join(' / ') || null;
        const full = q.awarded !== null && q.awarded === q.marks;
        return (
          <Card key={q.id}>
            <Row style={{ justifyContent: 'space-between', flexWrap: 'nowrap', alignItems: 'flex-start' }}>
              <T style={{ flexShrink: 1, fontWeight: '600' }}>
                {i + 1}. {q.text}
              </T>
              <Badge
                label={`${q.awarded ?? '—'}/${q.marks}`}
                tone={q.awarded === null ? 'neutral' : full ? 'success' : q.awarded > 0 ? 'warning' : 'danger'}
              />
            </Row>
            <T variant="muted">{fmt(t.quiz.given, { answer: show(q.given, q) })}</T>
            {r.answersShown && right ? <T>{fmt(t.quiz.correct, { answer: right })}</T> : null}
            {q.explanation ? <T variant="small">{q.explanation}</T> : null}
          </Card>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  status: { gap: 4, paddingVertical: space.md },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    padding: space.md,
    minHeight: 48,
  },
  choiceOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  choiceText: { fontSize: 15, color: colors.text, flexShrink: 1 },
  mark: { width: 20, height: 20, borderRadius: 4, borderWidth: 2, borderColor: colors.muted },
  markRadio: { borderRadius: 10 },
  markOn: { borderColor: colors.primary, backgroundColor: colors.primary },
});
