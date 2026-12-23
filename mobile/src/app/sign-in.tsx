import { Redirect } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { Button, ErrorLine, Field, Screen, T, errorText } from '@/components/ui';
import { space } from '@/constants/theme';
import { fmt, useI18n } from '@/i18n';
import { useAuth } from '@/lib/auth';

/** Step 2: phone or email and password, for the chosen school. */
export default function SignInScreen() {
  const { t } = useI18n();
  const { school, signIn, chooseSchool } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!school) return <Redirect href="/school" />;

  async function submit() {
    if (!identifier.trim() || !password) {
      setError(t.signIn.missing);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signIn(identifier, password);
      // The root stack swaps to the signed-in screens on its own.
    } catch (err) {
      setError(errorText(err, t.common.error, t.common.offline));
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ gap: space.sm, marginTop: space.xxl }}>
          <T variant="title">{t.signIn.title}</T>
          <T variant="muted">{fmt(t.signIn.subtitle, { school: school.name })}</T>
        </View>
        <Field
          label={t.signIn.identifier}
          placeholder={t.signIn.identifierPlaceholder}
          value={identifier}
          onChangeText={setIdentifier}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          textContentType="username"
          returnKeyType="next"
        />
        <Field
          label={t.signIn.password}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        <ErrorLine text={error} />
        <Button label={t.signIn.submit} onPress={submit} loading={busy} />
        <Button kind="ghost" label={t.signIn.changeSchool} onPress={() => void chooseSchool(null)} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
