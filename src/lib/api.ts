import type {
  DashboardStats,
  LanguageMode,
  LearningSession,
  SessionMode,
  UserProfile,
  VisualPayload,
} from '../types';

let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (authToken) {
    headers.set('Authorization', `Bearer ${authToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function registerAccount(payload: {
  name: string;
  email: string;
  password: string;
  preferredLanguage: LanguageMode;
}): Promise<{ token: string; user: UserProfile }> {
  return apiFetch('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function loginAccount(payload: {
  email: string;
  password: string;
}): Promise<{ token: string; user: UserProfile }> {
  return apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateLanguagePreference(preferredLanguage: LanguageMode): Promise<void> {
  await apiFetch('/api/auth/preferences', {
    method: 'PATCH',
    body: JSON.stringify({ preferredLanguage }),
  });
}

export async function fetchDashboard(): Promise<DashboardStats> {
  return apiFetch('/api/dashboard');
}

export async function fetchSessions(): Promise<LearningSession[]> {
  const res = await apiFetch<{ sessions: LearningSession[] }>('/api/sessions');
  return res.sessions;
}

export async function fetchSession(sessionId: string): Promise<LearningSession> {
  const res = await apiFetch<{ session: LearningSession }>(`/api/sessions/${sessionId}`);
  return res.session;
}

export async function createSession(params: {
  question: string;
  mode: SessionMode;
  subject?: string;
  sourceType?: 'text' | 'voice';
  file?: File | null;
}): Promise<LearningSession> {
  const form = new FormData();
  form.append('question', params.question);
  form.append('mode', params.mode);
  if (params.subject) form.append('subject', params.subject);
  if (params.sourceType) form.append('sourceType', params.sourceType);
  if (params.file) form.append('file', params.file);

  const res = await apiFetch<{ session: LearningSession }>('/api/sessions', {
    method: 'POST',
    body: form,
  });
  return res.session;
}

export async function startSessionLearning(sessionId: string): Promise<LearningSession> {
  const res = await apiFetch<{ session: LearningSession }>(`/api/sessions/${sessionId}/start`, {
    method: 'POST',
  });
  return res.session;
}

export async function submitSessionResponse(
  sessionId: string,
  payload: { text: string; code?: string | null }
): Promise<LearningSession> {
  const res = await apiFetch<{ session: LearningSession }>(`/api/sessions/${sessionId}/respond`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.session;
}

export async function revealSessionSolution(sessionId: string): Promise<LearningSession> {
  const res = await apiFetch<{ session: LearningSession }>(`/api/sessions/${sessionId}/reveal`, {
    method: 'POST',
  });
  return res.session;
}

export async function requestVisualExplanation(
  sessionId: string
): Promise<{ session: LearningSession; visual: VisualPayload }> {
  return apiFetch(`/api/sessions/${sessionId}/visual`, {
    method: 'POST',
  });
}

export async function recordStudyTime(sessionId: string, seconds: number): Promise<void> {
  await apiFetch(`/api/sessions/${sessionId}/study-time`, {
    method: 'POST',
    body: JSON.stringify({ seconds }),
  });
}

export async function runOrFormatCode(payload: {
  language: string;
  code: string;
  sampleInput?: string;
  action: 'run' | 'format';
}): Promise<{
  runtimeType: 'sandbox' | 'simulated-trace' | 'formatted';
  stdout: string[];
  returnValue: string | null;
  error: string | null;
  formattedCode?: string;
  executionMs: number;
}> {
  return apiFetch('/api/code/run', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function requestTTSAudio(
  text: string,
  language: LanguageMode
): Promise<{ audioBase64: string; mimeType: string }> {
  return apiFetch('/api/ai/tts', {
    method: 'POST',
    body: JSON.stringify({ text, language }),
  });
}

export async function transcribeAudioBlob(blob: Blob): Promise<string> {
  const form = new FormData();
  form.append('audio', blob, 'recording.webm');
  const res = await apiFetch<{ transcript: string }>('/api/ai/transcribe', {
    method: 'POST',
    body: form,
  });
  return res.transcript;
}

export async function fetchAuthenticatedBlobUrl(url: string): Promise<string> {
  const headers = new Headers();
  if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error('Unable to load attachment preview');
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
