import { auth } from './firebase';

// Session tokens are held strictly in memory (never in localStorage or sessionStorage)
let memoryUserToken: string | null = null;
let memoryAdminToken: string | null = null;

export function setMemoryUserToken(token: string | null) {
  memoryUserToken = token;
}

export function setMemoryAdminToken(token: string | null) {
  memoryAdminToken = token;
}

export function getMemoryUserToken(): string | null {
  return memoryUserToken;
}

export function getMemoryAdminToken(): string | null {
  return memoryAdminToken;
}

export async function resolveUserAuthToken(): Promise<string | null> {
  if (memoryUserToken) return memoryUserToken;
  if (auth.currentUser) {
    return auth.currentUser.getIdToken();
  }
  return null;
}

export async function resolveAdminAuthToken(): Promise<string | null> {
  if (memoryAdminToken) return memoryAdminToken;
  if (auth.currentUser) {
    return auth.currentUser.getIdToken();
  }
  return null;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    formData?: FormData;
    authMode?: 'none' | 'user' | 'admin';
  } = {}
): Promise<T> {
  const { method = 'GET', body, formData, authMode = 'none' } = options;

  const headers: Record<string, string> = {};
  if (authMode === 'user') {
    const token = await resolveUserAuthToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  } else if (authMode === 'admin') {
    const token = await resolveAdminAuthToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  let finalBody: BodyInit | undefined;
  if (formData) {
    finalBody = formData;
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    finalBody = JSON.stringify(body);
  }

  const res = await fetch(url, {
    method,
    headers,
    body: finalBody,
  });

  const text = await res.text();
  const contentType = res.headers.get('content-type') || '';
  let parsed: Record<string, unknown> = {};
  let jsonValid = false;

  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
      jsonValid = typeof parsed === 'object' && parsed !== null;
    } catch {
      jsonValid = false;
    }
  }

  if (!res.ok) {
    const message =
      jsonValid && typeof parsed.error === 'string'
        ? parsed.error
        : `Request failed with status ${res.status}`;
    const code = jsonValid && typeof parsed.code === 'string' ? parsed.code : undefined;
    throw new ApiError(message, res.status, code);
  }

  if (!jsonValid && !contentType.includes('application/json')) {
    throw new ApiError('Unexpected non-JSON response from server.', res.status || 502);
  }

  return parsed as T;
}

export async function fetchAuthorizedBlobUrl(
  url: string,
  authMode: 'user' | 'admin'
): Promise<{ blobUrl: string; mimeType: string }> {
  const token =
    authMode === 'admin' ? await resolveAdminAuthToken() : await resolveUserAuthToken();
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new ApiError('Unable to load protected receipt file.', res.status);
  }
  const blob = await res.blob();
  return {
    blobUrl: URL.createObjectURL(blob),
    mimeType: blob.type || 'image/jpeg',
  };
}
