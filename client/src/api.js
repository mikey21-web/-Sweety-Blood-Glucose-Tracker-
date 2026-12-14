const API_URL = import.meta.env.VITE_API_URL || '/api';
const TOKEN_KEY = 'sweety_token';
const USER_KEY = 'sweety_user';
const QUEUE_KEY = 'sweety_offline_queue';

export class ApiError extends Error {
  constructor(message, status, extra = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    Object.assign(this, extra);
  }
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser() {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function saveSession({ token, user }) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export async function api(path, { method = 'GET', body, queue = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    if (queue && method !== 'GET' && !path.startsWith('/auth')) {
      enqueueWrite({ path, method, body });
      throw new ApiError(
        'You are offline. Saved on this device and it will sync when you reconnect.',
        0,
        { offlineQueued: true }
      );
    }
    throw new ApiError('Cannot reach the server. Is the API running?', 0);
  }

  if (response.status === 204) return null;

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(data.error || 'Something went wrong.', response.status, {
      twoFactorRequired: Boolean(data.twoFactorRequired),
    });
  }
  return data;
}

function readQueue() {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) || '[]');
  } catch {
    return [];
  }
}

function writeQueue(items) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
}

function enqueueWrite(item) {
  writeQueue([...readQueue(), { ...item, queuedAt: new Date().toISOString() }]);
}

export function getQueuedWrites() {
  return readQueue();
}

// Replays queued writes in order. Stops on network errors, drops items the
// server rejects so one bad entry cannot block the rest forever.
export async function flushQueue() {
  const items = readQueue();
  if (items.length === 0) return { synced: 0, dropped: 0 };

  const remaining = [];
  let synced = 0;
  let dropped = 0;

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];
    try {
      await api(item.path, { method: item.method, body: item.body, queue: false });
      synced += 1;
    } catch (err) {
      if (err.status === 0) {
        remaining.push(...items.slice(index));
        break;
      }
      dropped += 1;
    }
  }

  writeQueue(remaining);
  return { synced, dropped };
}

export async function apiDownload(path, filename) {
  const token = getToken();
  const response = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new ApiError(data.error || 'Download failed.', response.status);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
