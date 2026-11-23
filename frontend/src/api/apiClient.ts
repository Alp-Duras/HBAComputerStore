import type { ApiErrorBody, ErrorCode } from '@bha/shared';

/** A failed API call, carrying the standard error envelope (API.md §4). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ErrorCode | 'NETWORK_ERROR';
  readonly details: unknown[];
  readonly requestId: string | null;

  constructor(
    status: number,
    code: ApiError['code'],
    message: string,
    details: unknown[] = [],
    requestId: string | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

export interface ApiEnvelope<T, M = undefined> {
  data: T;
  meta: M;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal | undefined;
}

/** Calls `/api…` (relative, same origin through the Vite proxy) and unwraps `{ data, meta }`. */
export async function apiRequest<T, M = undefined>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiEnvelope<T, M>> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: options.method ?? 'GET',
      credentials: 'same-origin',
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : null,
      signal: options.signal ?? null,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      "We couldn't reach the store. Check your connection and try again.",
    );
  }

  if (res.status === 204) return { data: undefined as T, meta: undefined as M };
  const json = (await res.json().catch(() => null)) as
    (Partial<ApiErrorBody> & { data?: T; meta?: M }) | null;
  if (!res.ok || !json || json.error) {
    const err = json?.error;
    throw new ApiError(
      res.status,
      err?.code ?? 'INTERNAL_ERROR',
      err?.message ?? 'Something went wrong on our side. Try again.',
      err?.details ?? [],
      err?.requestId ?? res.headers.get('x-request-id'),
    );
  }
  return { data: json.data as T, meta: json.meta as M };
}

export async function apiGet<T, M = undefined>(path: string, signal?: AbortSignal) {
  return apiRequest<T, M>(path, { signal });
}
