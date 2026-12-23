import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { Chips } from '@/components/controls';
import { Button, Empty, ErrorLine, Field, QueryView, Screen, errorText } from '@/components/ui';
import { homeworkOptionsQuery, setHomework, type HomeworkOption } from '@/features/staff/api';
import { useI18n } from '@/i18n';
import { addDays, isoDate } from '@/lib/dates';

export default function NewHomework() {
  const query = useQuery(homeworkOptionsQuery());
  const { t } = useI18n();
  return (
    <QueryView query={query}>
      {(options) =>
        options.length === 0 ? (
          <Screen edges={[]}>
            <Empty text={t.setHw.noSubjects} />
          </Screen>
        ) : (
          <Form options={options} />
        )
      }
    </QueryView>
  );
}

function Form({ options }: { options: HomeworkOption[] }) {
  const { t, date } = useI18n();
  const queryClient = useQueryClient();
  const key = (o: HomeworkOption) => `${o.sectionId}|${o.classSubjectId}`;
  const [pick, setPick] = useState<string>(key(options[0]));
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const today = isoDate();
  const dues = [1, 2, 3, 7].map((n) => addDays(today, n));
  const [due, setDue] = useState(dues[0]);

  const save = useMutation({
    mutationFn: () => {
      const o = options.find((x) => key(x) === pick)!;
      return setHomework({
        sectionId: o.sectionId,
        classSubjectId: o.classSubjectId,
        title: title.trim(),
        description: description.trim() || undefined,
        dueDate: due,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['homework'] });
      router.back();
    },
  });

  return (
    <Screen edges={[]}>
      <Chips
        label={t.setHw.classSubject}
        options={options.map((o) => ({ value: key(o), label: `${o.subjectName} · ${o.className} ${o.sectionName}` }))}
        value={pick}
        onChange={setPick}
      />
      <Field label={t.setHw.title} value={title} onChangeText={setTitle} placeholder={t.setHw.titlePlaceholder} maxLength={200} />
      <Field
        label={t.setHw.details}
        value={description}
        onChangeText={setDescription}
        placeholder={t.setHw.detailsPlaceholder}
        multiline
      />
      <Chips label={t.setHw.due} options={dues.map((d) => ({ value: d, label: date(d) }))} value={due} onChange={setDue} />
      <ErrorLine text={save.error ? errorText(save.error, t.common.error, t.common.offline) : null} />
      <Button label={t.setHw.give} onPress={() => save.mutate()} loading={save.isPending} disabled={!title.trim()} />
    </Screen>
  );
}
