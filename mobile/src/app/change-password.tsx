import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { Button, ErrorLine, Field, Screen, T, errorText } from '@/components/ui';
import { space } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';

/** Accounts given a password by the school must choose their own first. */
export default function ChangePasswordScreen() {
  const { t } = useI18n();
  const { changePassword, signOut } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (next.length < 6) return setError(t.changePassword.tooShort);
    if (next !== confirm) return setError(t.changePassword.mismatch);
    setBusy(true);
    setError(null);
    try {
      await changePassword(current, next);
    } catch (err) {
      setError(errorText(err, t.common.error, t.common.offline));
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ gap: space.sm, marginTop: space.xl }}>
          <T variant="title">{t.changePassword.title}</T>
          <T variant="muted">{t.changePassword.subtitle}</T>
        </View>
        <Field label={t.changePassword.current} value={current} onChangeText={setCurrent} secureTextEntry />
        <Field
          label={t.changePassword.next}
          value={next}
          onChangeText={setNext}
          secureTextEntry
          textContentType="newPassword"
        />
        <Field
          label={t.changePassword.confirm}
          value={confirm}
          onChangeText={setConfirm}
          secureTextEntry
          textContentType="newPassword"
        />
        <ErrorLine text={error} />
        <Button label={t.changePassword.submit} onPress={submit} loading={busy} />
        <Button kind="ghost" label={t.settings.signOut} onPress={() => void signOut()} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
