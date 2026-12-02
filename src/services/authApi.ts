import { AuthUser } from '../types/auth';

export class AuthApiError extends Error {
  status: number;
  code?: string;
  email?: string;

  constructor(
    message: string,
    status: number,
    options?: { code?: string; email?: string }
  ) {
    super(message);
    this.name = 'AuthApiError';
    this.status = status;
    this.code = options?.code;
    this.email = options?.email;
  }
}

export interface OtpDeliveryResponse {
  message: string;
  email?: string;
  deliveryMode?: 'smtp' | 'ethereal';
  previewUrl?: string;
}

async function authFetch<T>(
  url: string,
  options?: { method?: 'GET' | 'POST'; body?: Record<string, unknown> }
): Promise<T> {
  const method = options?.method ?? 'GET';
  const res = await fetch(url, {
    method,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      ...(options?.body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(options?.body ? { body: JSON.stringify(options.body) } : {}),
  });

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new AuthApiError(
      typeof data.error === 'string'
        ? data.error
        : 'Authentication request failed. Please try again.',
      res.status,
      {
        code: typeof data.code === 'string' ? data.code : undefined,
        email: typeof data.email === 'string' ? data.email : undefined,
      }
    );
  }

  return data as T;
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const data = await authFetch<{ authenticated?: boolean; user?: AuthUser | null }>(
      '/api/auth/me'
    );
    return data.user ?? null;
  } catch {
    return null;
  }
}

export async function registerWithEmail(params: {
  displayName: string;
  email: string;
  password: string;
}): Promise<OtpDeliveryResponse> {
  return authFetch<OtpDeliveryResponse>('/api/auth/register', {
    method: 'POST',
    body: params,
  });
}

export async function verifyRegistrationOtp(params: {
  email: string;
  otp: string;
}): Promise<AuthUser> {
  const data = await authFetch<{ user: AuthUser }>('/api/auth/verify-otp', {
    method: 'POST',
    body: params,
  });
  return data.user;
}

export async function resendOtp(params: {
  email: string;
  purpose: 'register' | 'reset_password';
}): Promise<OtpDeliveryResponse> {
  return authFetch<OtpDeliveryResponse>('/api/auth/resend-otp', {
    method: 'POST',
    body: params,
  });
}

export async function loginWithEmail(params: {
  email: string;
  password: string;
}): Promise<AuthUser> {
  const data = await authFetch<{ user: AuthUser }>('/api/auth/login', {
    method: 'POST',
    body: params,
  });
  return data.user;
}

export async function requestPasswordReset(params: {
  email: string;
}): Promise<OtpDeliveryResponse> {
  return authFetch<OtpDeliveryResponse>('/api/auth/forgot-password', {
    method: 'POST',
    body: params,
  });
}

export async function resetPasswordWithOtp(params: {
  email: string;
  otp: string;
  newPassword: string;
}): Promise<{ ok: boolean; message: string }> {
  return authFetch<{ ok: boolean; message: string }>('/api/auth/reset-password', {
    method: 'POST',
    body: params,
  });
}

export async function logoutEmailSession(): Promise<void> {
  await authFetch<{ ok: boolean }>('/api/auth/logout', {
    method: 'POST',
    body: {},
  });
}
