import * as SecureStore from 'expo-secure-store';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://fitcoach-apiv1.duckdns.org').replace(/\/+$/, '');
const KEY = 'fitcoach.jwt.v1';
let token = null;
let expirationHandler = null;
export class ApiError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export async function restoreToken() {
  token = await SecureStore.getItemAsync(KEY);
  return token;
}
export async function saveToken(value) {
  await SecureStore.setItemAsync(KEY, value);
  token = value;
}
export async function clearToken() {
  token = null;
  await SecureStore.deleteItemAsync(KEY);
}
export function onUnauthorized(fn) { expirationHandler = fn; return () => { if (expirationHandler === fn) expirationHandler = null; }; }
export async function api(path, { method = 'GET', body, timeout = 30000, auth = true } = {}) {
  const sentToken = auth ? token : null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(API_URL + path, {
      method, signal: controller.signal,
      headers: { Accept: 'application/json', ...(body !== undefined ? {'Content-Type': 'application/json'} : {}), ...(sentToken ? { Authorization: 'Bearer ' + sentToken } : {}) },
      ...(body !== undefined ? {body: JSON.stringify(body)} : {}),
    });
    const raw = await res.text();
    let data = null;
    try { if (raw) data = JSON.parse(raw); } catch { /* non-JSON gateway error */ }
    if (res.status === 401 && sentToken && sentToken === token) {
      // In-memory state is cleared even if persistent storage fails.
      await clearToken().catch(() => {});
      expirationHandler?.();
    }
    if (!res.ok) throw new ApiError(res.status, Array.isArray(data?.message) ? data.message.join('\n') : data?.message || ('Server error (' + res.status + '). Please try again.'));
    if (raw && data === null && raw !== 'null') throw new ApiError(res.status, 'The server returned an unexpected response.');
    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(0, controller.signal.aborted ? 'The request timed out. Please retry.' : 'Cannot connect to FitCoach. Check your internet connection and try again.');
  } finally { clearTimeout(timer); }
}
export const query = params => Object.entries(params).map(([k,v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
