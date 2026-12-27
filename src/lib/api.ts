import type {
  GenerateResult,
  Project,
  ProjectDetail,
  ProjectSummary,
  ServerHealth,
} from '@/types';

import { DEMO, DEMO_MESSAGE } from './demo';

let accessToken: string | null = null;

/** Set by the auth provider whenever the Supabase session changes. */
export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code = 'error',
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (DEMO) {
    if (path === '/projects' && !init.method) return [] as T;
    throw new ApiError(DEMO_MESSAGE, 503, 'demo');
  }

  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);

  let response: Response;
  try {
    response = await fetch(`/api${path}`, { ...init, headers });
  } catch {
    throw new ApiError(
      'Cannot reach the ModelForge API. Is the server running on port 8787?',
      0,
      'network',
    );
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const record = (payload ?? {}) as { error?: string; code?: string };
    throw new ApiError(
      record.error ?? `Request failed (${response.status}).`,
      response.status,
      record.code ?? 'error',
    );
  }

  return payload as T;
}

/**
 * Reads a server-sent event stream with fetch, because EventSource cannot send
 * the Authorization header. Resolves when the server closes the stream.
 */
export async function streamEvents(
  path: string,
  onData: (data: string) => void,
  signal: AbortSignal,
  onOpen?: () => void,
): Promise<void> {
  const headers = new Headers({ Accept: 'text/event-stream' });
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);

  const response = await fetch(`/api${path}`, { headers, signal });
  if (!response.ok || !response.body) {
    throw new ApiError(`Request failed (${response.status}).`, response.status);
  }
  onOpen?.();

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });

    // Events end with a blank line. Keep any unfinished one for the next chunk.
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';
    for (const event of events) {
      const data = event
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trimStart())
        .join('\n');
      if (data) onData(data);
    }
  }
}

export const api = {
  health: () => request<ServerHealth>('/health'),

  generate: (prompt: string, currentCode?: string) =>
    request<GenerateResult>('/ai/generate', {
      method: 'POST',
      body: JSON.stringify({ prompt, currentCode }),
    }),

  repair: (prompt: string, code: string, error: string) =>
    request<GenerateResult>('/ai/repair', {
      method: 'POST',
      body: JSON.stringify({ prompt, code, error }),
    }),

  review: (prompt: string, code: string, imageDataUrl: string) =>
    request<{ ok: boolean; result?: GenerateResult }>('/ai/review', {
      method: 'POST',
      body: JSON.stringify({ prompt, code, imageDataUrl }),
    }),

  analyzeImage: (imageDataUrl: string, prompt: string) =>
    request<GenerateResult>('/ai/analyze-image', {
      method: 'POST',
      body: JSON.stringify({ imageDataUrl, prompt }),
    }),

  listProjects: () => request<ProjectSummary[]>('/projects'),

  getProject: (id: string) => request<ProjectDetail>(`/projects/${id}`),

  createProject: (input: {
    name?: string;
    prompt?: string;
    description?: string;
    code?: string;
    thumbnail?: string | null;
  }) => request<Project>('/projects', { method: 'POST', body: JSON.stringify(input) }),

  updateProject: (
    id: string,
    patch: {
      name?: string;
      prompt?: string;
      description?: string;
      code?: string;
      thumbnail?: string | null;
    },
  ) => request<Project>(`/projects/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),

  deleteProject: (id: string) => request<void>(`/projects/${id}`, { method: 'DELETE' }),

  // Generic methods for media jobs
  get: <T>(path: string, options?: { params?: Record<string, string | number | boolean> }) => {
    const query = options?.params ? '?' + new URLSearchParams(
      Object.entries(options.params).reduce((acc, [k, v]) => {
        acc[k] = String(v);
        return acc;
      }, {} as Record<string, string>)
    ).toString() : '';
    return request<T>(`/media${path}${query}`);
  },

  post: <T>(path: string, body?: unknown) =>
    request<T>(`/media${path}`, { method: 'POST', body: body ? JSON.stringify(body) : undefined }),
};
