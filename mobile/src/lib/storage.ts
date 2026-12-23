import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/**
 * Small JSON values kept in the device keychain / keystore. The web build
 * (used only for previews during development) has no keychain, so it falls
 * back to localStorage.
 */
const web = Platform.OS === 'web';

async function getItem(key: string): Promise<string | null> {
  return web ? globalThis.localStorage?.getItem(key) ?? null : SecureStore.getItemAsync(key);
}

async function setItem(key: string, value: string): Promise<void> {
  if (web) globalThis.localStorage?.setItem(key, value);
  else await SecureStore.setItemAsync(key, value);
}

async function removeItem(key: string): Promise<void> {
  if (web) globalThis.localStorage?.removeItem(key);
  else await SecureStore.deleteItemAsync(key);
}

export async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    if (value === null || value === undefined) await removeItem(key);
    else await setItem(key, JSON.stringify(value));
  } catch {
    // Not being able to remember the session must not block signing in.
  }
}

export const KEYS = {
  school: 'erp.school',
  session: 'erp.session',
  locale: 'erp.locale',
  push: 'erp.push',
} as const;
