export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const form = init.body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: init.method ?? 'GET',
      headers: init.body && !form ? { 'content-type': 'application/json' } : undefined,
      body: form ? (init.body as FormData) : init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError("We couldn't reach the server. Check your connection and try again.", 0);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(data?.error ?? 'Something went wrong. Please try again.', response.status);
  return data as T;
}

/** A full page load, so nothing from the previous person stays in memory. */
export function signInAgain() {
  window.location.assign(window.location.pathname.startsWith('/admin') ? '/login/admin' : '/login');
}
