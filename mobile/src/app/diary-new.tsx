import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Chips, ToggleRow } from '@/components/controls';
import { Button, Card, Empty, ErrorLine, Field, QueryView, Screen, T, errorText } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import {
  DIARY_CATEGORIES,
  byRoll,
  diarySectionsQuery,
  diaryStudentsQuery,
  writeDiaryNote,
  type DiaryCategory,
} from '@/features/staff/api';
import { useI18n } from '@/i18n';

export default function NewDiaryNote() {
  const { t } = useI18n();
  const sections = useQuery(diarySectionsQuery());
  return (
    <QueryView query={sections}>
      {(list) =>
        list.length === 0 ? (
          <Screen edges={[]}>
            <Empty text={t.today.noClasses} />
          </Screen>
        ) : (
          <Form sections={list} />
        )
      }
    </QueryView>
  );
}

function Form({ sections }: { sections: { sectionId: string; sectionName: string; className: string }[] }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [sectionId, setSectionId] = useState(sections[0].sectionId);
  const [who, setWho] = useState<'class' | 'some'>('class');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [category, setCategory] = useState<DiaryCategory>('note');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [needsSignature, setNeedsSignature] = useState(false);
  const [allowReply, setAllowReply] = useState(false);
  const students = useQuery({ ...diaryStudentsQuery(sectionId), enabled: who === 'some' });

  const save = useMutation({
    mutationFn: () =>
      writeDiaryNote({
        sectionId,
        studentIds: who === 'some' ? [...picked] : undefined,
        category,
        title: title.trim(),
        body: body.trim(),
        needsSignature,
        allowReply,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['diary'] });
      router.back();
    },
  });

  const ready = title.trim() && body.trim() && (who === 'class' || picked.size > 0);

  return (
    <Screen edges={[]}>
      <Chips
        label={t.write.section}
        options={sections.map((s) => ({ value: s.sectionId, label: `${s.className} · ${s.sectionName}` }))}
        value={sectionId}
        onChange={(v) => {
          setSectionId(v);
          setPicked(new Set());
        }}
      />
      <Chips
        label={t.write.to}
        options={[
          { value: 'class', label: t.write.wholeClass },
          { value: 'some', label: t.write.someStudents },
        ]}
        value={who}
        onChange={setWho}
      />
      {who === 'some' ? (
        <QueryView query={students}>
          {(list) => (
            <Card style={{ gap: 0, paddingVertical: space.xs }}>
              {byRoll(list).map((s, i) => {
                const on = picked.has(s.studentId);
                return (
                  <Pressable
                    key={s.studentId}
                    onPress={() =>
                      setPicked((p) => {
                        const n = new Set(p);
                        if (n.has(s.studentId)) n.delete(s.studentId);
                        else n.add(s.studentId);
                        return n;
                      })
                    }
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    style={[styles.line, i > 0 && styles.divider]}>
                    <View style={[styles.box, on && styles.boxOn]}>{on ? <Text style={styles.tick}>✓</Text> : null}</View>
                    <T>
                      {s.rollNo ? `${s.rollNo}. ` : ''}
                      {s.name}
                    </T>
                  </Pressable>
                );
              })}
            </Card>
          )}
        </QueryView>
      ) : null}
      <Chips
        label={t.write.category}
        options={DIARY_CATEGORIES.map((c) => ({ value: c, label: t.diary.categories[c] }))}
        value={category}
        onChange={setCategory}
      />
      <Field label={t.write.title} value={title} onChangeText={setTitle} maxLength={200} />
      <Field label={t.write.message} value={body} onChangeText={setBody} multiline />
      <Card>
        <ToggleRow label={t.write.needsSignature} hint={t.write.needsSignatureHint} value={needsSignature} onChange={setNeedsSignature} />
        <ToggleRow label={t.write.allowReply} value={allowReply} onChange={setAllowReply} />
      </Card>
      <ErrorLine text={save.error ? errorText(save.error, t.common.error, t.common.offline) : null} />
      <Button label={t.write.send} onPress={() => save.mutate()} loading={save.isPending} disabled={!ready} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  box: {
    width: 24,
    height: 24,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  tick: { color: '#fff', fontWeight: '700' },
});
