import { resolveErrorI18nKey } from './error-map';
import type { paths } from './schema';
import { clearAccessToken, getAccessToken, setAccessToken } from './token-store';

export interface ApiPaginationMeta {
  page?: number;
  limit?: number;
  total?: number;
  totalPages?: number;
  requestId?: string;
}

export interface ApiSuccessEnvelope<TData> {
  success: true;
  data: TData;
  meta?: ApiPaginationMeta;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    details?: Record<string, unknown>;
    requestId?: string;
  };
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly i18nKey: string;
  readonly details?: Record<string, unknown>;
  readonly requestId?: string;

  constructor(params: {
    status: number;
    code: string;
    i18nKey: string;
    details?: Record<string, unknown>;
    requestId?: string;
  }) {
    // Message uses the i18nKey rather than raw backend codes or hardcoded English prose
    super(params.i18nKey);
    this.name = 'ApiClientError';
    this.status = params.status;
    this.code = params.code;
    this.i18nKey = params.i18nKey;
    this.details = params.details;
    this.requestId = params.requestId;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  idempotencyKey?: string | boolean;
  skipAuth?: boolean;
  skipRefresh?: boolean;
}

const API_BASE_URL =
  process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:4000/api/v1';

let refreshPromise: Promise<string | null> | null = null;

function buildUrl(
  path: string,
  query?: Record<string, string | number | boolean | undefined | null>,
): string {
  const normalizedBase = API_BASE_URL.replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const fullPath = normalizedPath.startsWith('/api/v1')
    ? `${normalizedBase.replace(/\/api\/v1$/, '')}${normalizedPath}`
    : `${normalizedBase}${normalizedPath}`;

  if (!query) {
    return fullPath;
  }

  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value));
    }
  }
  const qs = searchParams.toString();
  return qs ? `${fullPath}?${qs}` : fullPath;
}

async function performTokenRefresh(): Promise<string | null> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const response = await fetch(buildUrl('/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        cache: 'no-store',
      });

      if (!response.ok) {
        clearAccessToken();
        return null;
      }

      const json = (await response.json()) as Partial<
        ApiSuccessEnvelope<{ accessToken?: string }>
      >;
      const nextToken = json.data?.accessToken ?? null;
      if (!nextToken) {
        clearAccessToken();
        return null;
      }

      setAccessToken(nextToken);
      return nextToken;
    } catch {
      clearAccessToken();
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function parseJsonSafe(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function isErrorEnvelope(payload: unknown): payload is ApiErrorEnvelope {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'success' in payload &&
    (payload as { success: unknown }).success === false &&
    'error' in payload &&
    typeof (payload as { error: unknown }).error === 'object' &&
    (payload as { error: unknown }).error !== null
  );
}

export async function apiRequest<TData>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiSuccessEnvelope<TData>> {
  const {
    body,
    query,
    idempotencyKey,
    skipAuth = false,
    skipRefresh = false,
    headers: customHeaders,
    ...restInit
  } = options;

  const headers = new Headers(customHeaders);
  headers.set('Accept', 'application/json');

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!skipAuth) {
    const token = getAccessToken();
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  if (idempotencyKey === true && !headers.has('Idempotency-Key')) {
    headers.set('Idempotency-Key', crypto.randomUUID());
  } else if (typeof idempotencyKey === 'string' && idempotencyKey.length > 0) {
    headers.set('Idempotency-Key', idempotencyKey);
  }

  const requestInit: RequestInit = {
    ...restInit,
    credentials: 'include',
    headers,
    body:
      body === undefined
        ? undefined
        : isFormData
          ? body
          : JSON.stringify(body),
  };

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), requestInit);
  } catch {
    throw new ApiClientError({
      status: 0,
      code: 'NETWORK_ERROR',
      i18nKey: 'errors.common.network',
    });
  }

  const payload = await parseJsonSafe(response);

  if (
    response.status === 401 &&
    !skipAuth &&
    !skipRefresh &&
    !path.includes('/auth/refresh') &&
    !path.includes('/auth/login')
  ) {
    const errorCode = isErrorEnvelope(payload) ? payload.error.code : 'AUTH_TOKEN_EXPIRED';
    if (errorCode === 'AUTH_TOKEN_EXPIRED') {
      const refreshedToken = await performTokenRefresh();
      if (refreshedToken) {
        const retryHeaders = new Headers(headers);
        retryHeaders.set('Authorization', `Bearer ${refreshedToken}`);
        const retryResponse = await fetch(buildUrl(path, query), {
          ...requestInit,
          headers: retryHeaders,
        });
        const retryPayload = await parseJsonSafe(retryResponse);
        if (retryResponse.ok) {
          return retryPayload as ApiSuccessEnvelope<TData>;
        }
        if (isErrorEnvelope(retryPayload)) {
          throw new ApiClientError({
            status: retryResponse.status,
            code: retryPayload.error.code,
            i18nKey: resolveErrorI18nKey(retryPayload.error.code),
            details: retryPayload.error.details,
            requestId: retryPayload.error.requestId,
          });
        }
        throw new ApiClientError({
          status: retryResponse.status,
          code: 'UNKNOWN_ERROR',
          i18nKey: 'errors.common.unknown',
        });
      }
    }
  }

  if (!response.ok) {
    if (isErrorEnvelope(payload)) {
      throw new ApiClientError({
        status: response.status,
        code: payload.error.code,
        i18nKey: resolveErrorI18nKey(payload.error.code),
        details: payload.error.details,
        requestId: payload.error.requestId,
      });
    }

    throw new ApiClientError({
      status: response.status,
      code: 'UNKNOWN_ERROR',
      i18nKey: 'errors.common.unknown',
    });
  }

  return payload as ApiSuccessEnvelope<TData>;
}

export const apiClient = {
  get<TData>(path: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>) {
    return apiRequest<TData>(path, { ...options, method: 'GET' });
  },
  post<TData>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) {
    return apiRequest<TData>(path, { ...options, method: 'POST', body });
  },
  patch<TData>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) {
    return apiRequest<TData>(path, { ...options, method: 'PATCH', body });
  },
  put<TData>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) {
    return apiRequest<TData>(path, { ...options, method: 'PUT', body });
  },
  delete<TData>(path: string, options?: Omit<ApiRequestOptions, 'method'>) {
    return apiRequest<TData>(path, { ...options, method: 'DELETE' });
  },
};

export type ApiPaths = paths;
