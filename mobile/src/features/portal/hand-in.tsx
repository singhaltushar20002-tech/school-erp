import { useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import { Button, ErrorLine, Field, Row, T, errorText } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { uploadFile, type LocalFile } from '@/lib/api';

import { handInHomework, homeworkQuery, homeworkUploadPath, type PortalHomework } from './api';

const MAX_FILES = 10;

/** Picks photos or documents of the child's work and hands the homework in. */
export function HandIn({ studentId, homework }: { studentId: string; homework: PortalHomework }) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = (more: LocalFile[]) => setFiles((f) => [...f, ...more].slice(0, MAX_FILES));

  async function camera() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return Alert.alert(t.handIn.cameraDenied);
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (!res.canceled) add(res.assets.map(asImage));
  }

  async function photos() {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 0.6,
      selectionLimit: MAX_FILES,
    });
    if (!res.canceled) add(res.assets.map(asImage));
  }

  async function documents() {
    const res = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
    if (!res.canceled) {
      add(
        res.assets.map((a) => ({
          uri: a.uri,
          name: a.name,
          mimeType: a.mimeType ?? 'application/octet-stream',
        })),
      );
    }
  }

  async function submit() {
    if (files.length === 0 && !note.trim()) return setError(t.handIn.nothing);
    setBusy(true);
    setError(null);
    try {
      const fileIds: string[] = [];
      for (const f of files) {
        fileIds.push((await uploadFile(homeworkUploadPath(studentId), f)).fileId);
      }
      await handInHomework(studentId, homework.id, {
        ...(fileIds.length ? { fileIds } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      await queryClient.invalidateQueries({ queryKey: homeworkQuery(studentId).queryKey });
      setFiles([]);
      setNote('');
      setOpen(false);
      Alert.alert(t.handIn.done);
    } catch (err) {
      setError(errorText(err, t.common.error, t.common.offline));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <Button
        kind="secondary"
        label={homework.handedIn ? t.handIn.again : t.handIn.open}
        onPress={() => setOpen(true)}
      />
    );
  }

  return (
    <View style={{ gap: space.sm }}>
      <T variant="label">{t.handIn.title}</T>
      <Row>
        <Button kind="secondary" label={t.handIn.camera} onPress={() => void camera()} />
        <Button kind="secondary" label={t.handIn.photos} onPress={() => void photos()} />
        <Button kind="secondary" label={t.handIn.files} onPress={() => void documents()} />
      </Row>
      {files.map((f, i) => (
        <Row key={`${f.uri}-${i}`} style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <T numberOfLines={1} style={{ flexShrink: 1 }}>
            📎 {f.name}
          </T>
          <Pressable
            onPress={() => setFiles((all) => all.filter((_, j) => j !== i))}
            accessibilityRole="button"
            accessibilityLabel={t.handIn.remove}
            hitSlop={8}>
            <Text style={{ color: colors.danger, fontWeight: '600' }}>{t.handIn.remove}</Text>
          </Pressable>
        </Row>
      ))}
      <Field
        label={t.handIn.note}
        placeholder={t.handIn.notePlaceholder}
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={2000}
      />
      <ErrorLine text={error} />
      <Button label={t.handIn.submit} onPress={() => void submit()} loading={busy} />
      <Button kind="ghost" label={t.common.cancel} onPress={() => setOpen(false)} disabled={busy} />
    </View>
  );
}

function asImage(a: ImagePicker.ImagePickerAsset, i: number): LocalFile {
  const mimeType = a.mimeType ?? 'image/jpeg';
  const ext = mimeType.split('/')[1] ?? 'jpg';
  return { uri: a.uri, name: a.fileName ?? `photo-${Date.now()}-${i}.${ext}`, mimeType };
}
