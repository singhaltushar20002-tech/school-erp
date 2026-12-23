import * as SecureStore from 'expo-secure-store';

/** Small JSON values kept in the device keychain / keystore. */
export async function readJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await SecureStore.getItemAsync(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  if (value === null || value === undefined) {
    await SecureStore.deleteItemAsync(key);
  } else {
    await SecureStore.setItemAsync(key, JSON.stringify(value));
  }
}

export const KEYS = {
  school: 'erp.school',
  session: 'erp.session',
  locale: 'erp.locale',
} as const;
