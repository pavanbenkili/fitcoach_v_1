import { Platform } from 'react-native';
import { activity } from './activity';
import * as SecureStore from 'expo-secure-store';

export const API_URL = process.env.EXPO_PUBLIC_API_URL || 'https://fitcoach-apiv1.duckdns.org';

const KEY = 'fitcoach_token';
const web = Platform.OS === 'web';
let token: string | null = null;
let onExpired: () => void = () => {};

export const session = {
  async load() {
    try {
      token = web ? localStorage.getItem(KEY) : await SecureStore.getItemAsync(KEY);
    } catch {
      token = null;
    }
    return token;
  },
  async set(value: string | null) {
    token = value;
    if (web) value ? localStorage.setItem(KEY, value) : localStorage.removeItem(KEY);
    else if (value) await SecureStore.setItemAsync(KEY, value);
    else await SecureStore.deleteItemAsync(KEY);
  },
  onExpired(fn: () => void) {
    onExpired = fn;
  },
};

export const currentToken = () => token;

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** A trainer acting for this user. */
  as?: string;
  silent?: boolean;
  loadingLabel?: string;
}

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const done = opts.silent ? () => {} : activity.begin(opts.loadingLabel ?? (opts.method === 'DELETE' ? 'Removing…' : opts.body !== undefined || opts.method === 'POST' || opts.method === 'PATCH' || opts.method === 'PUT' ? 'Saving…' : 'Loading…'));
  try {
    return await request<T>(path, opts);
  } finally {
    done();
  }
}

async function request<T>(path: string, opts: Options): Promise<T> {
  const used = token;
  const abort = new AbortController();
  // The AI coach can take a while to answer.
  const timer = setTimeout(() => abort.abort(), 60000);
  let res: Response;
  let text: string;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
      headers: { 'Content-Type': 'application/json', ...(used ? { Authorization: `Bearer ${used}` } : {}), ...(opts.as ? { 'x-trainee-id': opts.as } : {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: abort.signal,
    });
    text = await res.text();
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your internet connection and try again.');
  } finally {
    clearTimeout(timer);
  }
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (res.status === 401 && used) {
    await session.set(null);
    onExpired();
  }
  if (!res.ok) {
    const msg = Array.isArray(data?.message) ? data.message[0] : data?.message;
    throw new ApiError(res.status, msg ?? 'Something went wrong. Please try again.');
  }
  return data as T;
}
