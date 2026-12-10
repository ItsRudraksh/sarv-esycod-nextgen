import type { ProblemDetail } from './types';

export class ApiError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail: string;
  readonly problem?: ProblemDetail;
  readonly fieldErrors?: Record<string, string>;

  constructor(status: number, title: string, detail: string, problem?: ProblemDetail) {
    super(detail || title || `Request failed with status ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.title = title;
    this.detail = detail;
    this.problem = problem;
    this.fieldErrors = problem?.errors;
  }
}

export function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export async function ensureCsrfToken(): Promise<string | null> {
  const existing = getCookie('XSRF-TOKEN');
  if (existing) return existing;

  await fetch('/api/v1/auth/csrf', {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });

  return getCookie('XSRF-TOKEN');
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);

  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json, application/problem+json');
  }

  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (MUTATING_METHODS.has(method)) {
    const token = await ensureCsrfToken();
    if (token) {
      headers.set('X-XSRF-TOKEN', token);
    }
  }

  const response = await fetch(path, {
    ...options,
    method,
    headers,
    credentials: 'include',
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json') || contentType.includes('application/problem+json');

  if (!response.ok) {
    let problem: ProblemDetail | undefined;
    if (isJson) {
      try {
        problem = (await response.json()) as ProblemDetail;
      } catch {
        problem = undefined;
      }
    }

    const title = problem?.title ?? response.statusText ?? 'Request Error';
    const detail =
      problem?.detail ??
      (response.status === 401
        ? 'Your session has expired or credentials are invalid.'
        : response.status === 403
          ? 'You do not have permission to perform this action.'
          : response.status === 423
            ? 'Account is temporarily locked due to repeated failed sign-in attempts.'
            : `Request failed (${response.status}).`);

    throw new ApiError(response.status, title, detail, problem);
  }

  if (!isJson) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
