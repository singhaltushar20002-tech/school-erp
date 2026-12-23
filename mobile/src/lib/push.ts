import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { colors } from '@/constants/theme';

import { api } from './api';
import { KEYS, readJson, writeJson } from './storage';

// Show school notifications even while the app is open.
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

/**
 * Ask once for permission and register this phone with the school for
 * push. Quietly does nothing on the web, simulators, without permission or
 * before the app is linked to an Expo project (`eas init`).
 */
export async function registerPhone(): Promise<void> {
  if (Platform.OS === 'web' || !Device.isDevice) return;
  const id = projectId();
  if (!id) {
    console.warn('Push: no EAS projectId in app.json (run `npx eas-cli init`).');
    return;
  }
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'School',
      importance: AndroidImportance.HIGH,
      lightColor: colors.primary,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return;

  const token = (await Notifications.getExpoPushTokenAsync({ projectId: id })).data;
  await api('/notifications/devices', {
    method: 'PUT',
    body: { token, platform: Platform.OS === 'ios' ? 'ios' : 'android' },
  });
  await writeJson(KEYS.push, token);
}

/** On sign-out: no more pushes for that account to this phone. */
export async function forgetPhone(): Promise<void> {
  const token = await readJson<string>(KEYS.push);
  if (!token) return;
  try {
    await api('/notifications/devices/forget', { method: 'POST', body: { token } });
  } catch {
    // Offline: the server drops it when the next sign-in takes the token.
  }
  await writeJson(KEYS.push, null);
}
