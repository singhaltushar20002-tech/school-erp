import { Platform } from 'react-native';

/**
 * The backend's base URL, including the `/api` prefix. Set
 * `EXPO_PUBLIC_API_URL` for a phone on the network or a deployed server;
 * the default reaches a backend on this computer from a simulator (the
 * Android emulator sees the host as 10.0.2.2).
 */
export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL ??
  (Platform.OS === 'android' ? 'http://10.0.2.2:3900/api' : 'http://localhost:3900/api')
).replace(/\/+$/, '');
