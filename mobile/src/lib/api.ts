import { API_URL } from './config';

/**
 * Talks to the NestJS backend directly. Every school request carries the
 * school's slug in `x-tenant-id` and the access token; the backend wraps
 * answers as `{ success, statusCode, message, data }`, which this unwraps.
 * A 401 refreshes the token pair once (refresh tokens rotate, so parallel
 * requests share one refresh) and retries; if that fails the session ends.
 */

export interface Tokens {
  accessToken: string;
  refreshToken: string;
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
  }
}

interface ApiState {
  slug: string | null;
  tokens: Tokens | null;
  locale: string;
  onTokens: (tokens: Tokens) => void;
  onExpired: () => void;
}

const state: ApiState = {
  slug: null,
  tokens: null,
  locale: 'en',
  onTokens: () => {},
  onExpired: () => {},
};

export function configureApi(patch: Partial<ApiState>) {
  Object.assign(state, patch);
}

type Query = Record<string, string | number | boolean | undefined | null>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Query;
  signal?: AbortSignal;
  /** Send the access token (default true). */
  auth?: boolean;
  /** Override the school slug (used before one is saved). */
  slug?: string;
  headers?: Record<string, string>;
  /** Multipart body (file uploads); sent instead of `body`. */
  form?: FormData;
}

function url(path: string, query?: Query) {
  const qs = Object.entries(query ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return `${API_URL}${path}${qs ? `?${qs}` : ''}`;
}

async function send(path: string, opts: RequestOptions, accessToken?: string) {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'x-locale': state.locale,
  };
  const slug = opts.slug ?? state.slug;
  if (slug) headers['x-tenant-id'] = slug;
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (opts.body !== undefined && !opts.form) headers['Content-Type'] = 'application/json';
  Object.assign(headers, opts.headers);
  return fetch(url(path, opts.query), {
    method: opts.method ?? 'GET',
    headers,
    body: opts.form ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
    signal: opts.signal,
  });
}

async function parse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON (a proxy error page); fall through with the status.
  }
  if (!res.ok || json?.success === false) {
    const raw = json?.message;
    const message = Array.isArray(raw) ? raw.join('\n') : raw || `Request failed (${res.status})`;
    throw new ApiError(message, res.status, json?.code);
  }
  return (json && 'data' in json ? json.data : json) as T;
}

let refreshing: Promise<Tokens | null> | null = null;

async function refreshTokens(): Promise<Tokens | null> {
  const current = state.tokens;
  if (!current) return null;
  try {
    const res = await send('/auth/refresh', {
      method: 'POST',
      body: { refreshToken: current.refreshToken },
    });
    const data = await parse<{ access_token: string; refresh_token: string }>(res);
    const tokens = { accessToken: data.access_token, refreshToken: data.refresh_token };
    state.tokens = tokens;
    state.onTokens(tokens);
    return tokens;
  } catch (err) {
    // A network failure keeps the session; a refused refresh ends it.
    if (err instanceof ApiError) return null;
    throw err;
  }
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const useAuth = opts.auth !== false;
  const token = useAuth ? state.tokens?.accessToken : undefined;
  let res = await send(path, opts, token);
  if (res.status === 401 && useAuth && state.tokens) {
    refreshing ??= refreshTokens().finally(() => {
      refreshing = null;
    });
    const tokens = await refreshing;
    if (!tokens) {
      state.onExpired();
      throw new ApiError('Your session has ended. Please sign in again.', 401, 'SESSION_EXPIRED');
    }
    res = await send(path, opts, tokens.accessToken);
  }
  return parse<T>(res);
}

/** A file on the phone (from the camera, photos or the files app). */
export interface LocalFile {
  uri: string;
  name: string;
  mimeType: string;
}

/** Uploads one file as multipart `file`; answers `{ fileId }`. */
export function uploadFile(path: string, file: LocalFile) {
  const form = new FormData();
  // React Native's FormData takes { uri, name, type } for a file.
  form.append('file', { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
  return api<{ fileId: string }>(path, { method: 'POST', form });
}

/** A fresh key so a retried payment is not taken twice. */
export function idempotencyKey(): string {
  const rnd = () => Math.random().toString(16).slice(2, 10);
  return `${Date.now().toString(16)}-${rnd()}-${rnd()}`;
}
