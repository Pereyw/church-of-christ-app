const API_BASE = (process.env.NEXT_PUBLIC_GRACEFLOW_API_URL ?? 'http://localhost:4000/api').replace(/\/+$/, '');

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init.headers,
    },
    credentials: 'include',
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload && typeof payload === 'object' && 'message' in payload
      ? payload.message
      : null;
    const detail = typeof message === 'string'
      ? message
      : Array.isArray(message) && message.every((item) => typeof item === 'string')
        ? message.join('; ')
        : null;
    throw new Error(detail ?? `Request failed (HTTP ${response.status})`);
  }
  return payload as T;
}

export function authenticatedRequest<T>(path: string, accessToken: string, init: RequestInit = {}) {
  return apiRequest<T>(path, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${accessToken}` },
  });
}
