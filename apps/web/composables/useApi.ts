import type { ApiEnvelope } from '@clip/shared';
import { useOnboardingStore } from '~/stores/onboarding';

export class ApiClientError extends Error {
  code: string;
  statusCode: number;
  details?: unknown;

  constructor(code: string, message: string, statusCode: number, details?: unknown) {
    super(message);
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

function notifyTroubleHelper(code: string, message: string, statusCode: number) {
  if (!import.meta.client) return;
  try {
    const onboarding = useOnboardingStore();
    onboarding.reportRuntimeError({
      code,
      message,
      statusCode,
      routePath: typeof window !== 'undefined' ? window.location.pathname : '/'
    });
  } catch {
    // Abaikan jika store Pinia belum terinisialisasi
  }
}

export interface ApiRequestOptions extends RequestInit {
  silent?: boolean;
}

export async function apiRequest<T>(path: string, init: ApiRequestOptions = {}): Promise<ApiEnvelope<T>> {
  const { silent = false, ...fetchInit } = init;
  let response: Response;
  try {
    response = await fetch(path, {
      credentials: 'include',
      ...fetchInit,
      headers: {
        'Content-Type': 'application/json',
        ...(fetchInit.headers || {})
      }
    });
  } catch {
    const msg = 'Koneksi ke server studio lokal terputus. Pastikan npm run dev masih berjalan.';
    if (!silent) {
      notifyTroubleHelper('NETWORK_ERROR', msg, 0);
    }
    throw new ApiClientError('NETWORK_ERROR', msg, 0);
  }

  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success) {
    const code = payload?.error?.code || (response.status >= 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_FAILED');
    const message = payload?.error?.message || 'Permintaan gagal diproses.';
    if (!silent) {
      notifyTroubleHelper(code, message, response.status);
    }
    throw new ApiClientError(code, message, response.status, payload?.error?.details);
  }

  return payload;
}
