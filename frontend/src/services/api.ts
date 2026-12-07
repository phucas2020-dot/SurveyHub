import type { Answer, PublicSurvey, Results, Session, SubmitResult, Survey, SurveyInput, User } from '../types';

const base = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:7000').replace(/\/+$/, '');
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
async function request(path: string, method = 'GET', data?: unknown, token?: string): Promise<Response> {
  const headers: Record<string, string> = {};
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(base + path, { method, headers, body: data === undefined ? undefined : JSON.stringify(data), signal: AbortSignal.timeout(20000) });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach SurveyHub. Check your connection and try again.');
  }
  if (!response.ok) {
    let error: { code?: string; message?: string; title?: string } = {};
    try { error = await response.json(); } catch { /* Some gateway errors have no JSON body. */ }
    if (response.status === 401 && token) window.dispatchEvent(new Event('surveyhub:unauthorized'));
    throw new ApiError(response.status, error.code || 'HTTP_ERROR', error.message || error.title || `Request failed (HTTP ${response.status}).`);
  }
  return response;
}
async function json<T>(path: string, method = 'GET', data?: unknown, token?: string): Promise<T> {
  const response = await request(path, method, data, token);
  return response.json() as Promise<T>;
}
const surveyPath = (id: string) => `/api/surveys/${encodeURIComponent(id)}`;
const responsePath = (id: string) => `/api/responses/surveys/${encodeURIComponent(id)}`;
export const api = {
  register: (email: string, password: string) => json<User>('/api/auth/register', 'POST', { email, password }),
  login: (email: string, password: string) => json<Session>('/api/auth/login', 'POST', { email, password }),
  profile: (token: string) => json<User>('/api/auth/me', 'GET', undefined, token),
  list: (token: string) => json<Survey[]>('/api/surveys', 'GET', undefined, token),
  get: (id: string, token: string) => json<Survey>(surveyPath(id), 'GET', undefined, token),
  create: (input: SurveyInput, token: string) => json<Survey>('/api/surveys', 'POST', input, token),
  update: (id: string, input: SurveyInput, token: string) => json<Survey>(surveyPath(id), 'PUT', input, token),
  remove: async (id: string, token: string) => { await request(surveyPath(id), 'DELETE', undefined, token); },
  publish: (id: string, token: string) => json<Survey>(surveyPath(id) + '/publish', 'POST', undefined, token),
  close: (id: string, token: string) => json<Survey>(surveyPath(id) + '/close', 'POST', undefined, token),
  publicSurvey: (code: string) => json<PublicSurvey>(`/api/surveys/public/${encodeURIComponent(code)}`),
  submit: (code: string, answers: Answer[]) => json<SubmitResult>(`/api/responses/public/${encodeURIComponent(code)}`, 'POST', { answers }),
  results: (id: string, token: string) => json<Results>(responsePath(id) + '/results', 'GET', undefined, token),
  exportCsv: async (id: string, token: string) => (await request(responsePath(id) + '/export', 'GET', undefined, token)).blob(),
};
export const messageOf = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';
