import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform } from 'react-native';

import { Chips, ToggleRow } from '@/components/controls';
import { Button, Card, ErrorLine, Field, Screen, errorText } from '@/components/ui';
import { postNotice, type NoticeAudience } from '@/features/staff/api';
import { useI18n } from '@/i18n';

export default function NewNotice() {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<NoticeAudience>('all');
  const [pinned, setPinned] = useState(false);

  const save = useMutation({
    mutationFn: () => postNotice({ title: title.trim(), body: body.trim(), audience: { type: audience }, pinned }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['notices'] });
      router.back();
    },
  });

  const send = () => {
    const question = t.post.confirm.replace('{audience}', t.post.audience[audience]);
    if (Platform.OS === 'web') {
      if (globalThis.confirm?.(question)) save.mutate();
      return;
    }
    Alert.alert(question, undefined, [
      { text: t.common.cancel, style: 'cancel' },
      { text: t.post.send, onPress: () => save.mutate() },
    ]);
  };

  return (
    <Screen edges={[]}>
      <Chips
        label={t.post.to}
        options={(['all', 'guardians', 'students', 'staff'] as const).map((a) => ({ value: a, label: t.post.audience[a] }))}
        value={audience}
        onChange={setAudience}
      />
      <Field label={t.write.title} value={title} onChangeText={setTitle} maxLength={200} />
      <Field label={t.write.message} value={body} onChangeText={setBody} multiline />
      <Card>
        <ToggleRow label={t.post.pin} hint={t.post.pinHint} value={pinned} onChange={setPinned} />
      </Card>
      <ErrorLine text={save.error ? errorText(save.error, t.common.error, t.common.offline) : null} />
      <Button label={t.post.send} onPress={send} loading={save.isPending} disabled={!title.trim() || !body.trim()} />
    </Screen>
  );
}
