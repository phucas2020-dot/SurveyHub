import type { Answer, PublicSurvey, Results, Session, SubmitResult, Survey, SurveyInput, User } from '../types';

const base = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:7000').replace(/\/+$/, '');
export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
// Render Free can take about a minute to wake each service. A readiness check
// uses GET only, so retrying it cannot create duplicate surveys or responses.
type Area = 'auth' | 'survey' | 'response';
const REQUEST_TIMEOUT = 120_000;
const READY_TIMEOUT = 180_000;
// These are public liveness endpoints for the existing Render deployment.
// Only enable direct warm-up for this exact Gateway; local/dev stays unchanged.
const cloudGateway = 'https://surveyhub-gateway.onrender.com';
const cloudHealth: Record<Area, string> = {
  auth: 'https://surveyhub-auth.onrender.com/health',
  survey: 'https://surveyhub-survey.onrender.com/health',
  response: 'https://surveyhub-response.onrender.com/health',
};
const warming = new Set<Area>();
const warmedUntil = new Map<Area, number>();

function warmUp(...areas: Area[]): void {
  if (base !== cloudGateway) return;
  for (const area of areas) {
    if (warming.has(area) || (warmedUntil.get(area) || 0) > Date.now()) continue;
    warming.add(area);
    // Fire-and-forget, no credentials, no CORS preflight, no repeated timer.
    // An opaque response proves nothing about readiness; Gateway still checks it.
    void fetch(cloudHealth[area], {
      method: 'GET', mode: 'no-cors', credentials: 'omit', cache: 'no-store',
      referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(90_000),
    }).then(() => {
      warmedUntil.set(area, Date.now() + 120_000);
    }).catch(() => {
      // A failed hint cannot block a business request or skip the readiness gate.
      warmedUntil.set(area, Date.now() + 10_000);
    }).finally(() => warming.delete(area));
  }
}

const readyUntil = new Map<Area, number>();
const pending = new Map<Area, Promise<void>>();
const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const transient = (status: number) => [408, 429, 499, 502, 503, 504].includes(status);

async function waitForReady(area: Area): Promise<void> {
  const deadline = Date.now() + READY_TIMEOUT;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${base}/ready/${area}`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(Math.min(90_000, Math.max(1, deadline - Date.now())))
      });
      if ([401, 403, 404, 405].includes(response.status)) {
        throw new ApiError(response.status, 'READINESS_CONFIG', 'Service readiness check is not configured correctly. Your request was not sent.');
      }
      if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
        const data = await response.json();
        if (data.status === 'ready') return;
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      // Network errors and slow cold starts are retried only here.
    }
    if (Date.now() < deadline) await pause(Math.min(2500, deadline - Date.now()));
  }
  throw new ApiError(503, 'NOT_READY', 'SurveyHub is still starting or temporarily unavailable. Your request was not sent. Please try again.');
}

function prepare(area: Area): Promise<void> {
  if ((readyUntil.get(area) || 0) > Date.now()) return Promise.resolve();
  const existing = pending.get(area);
  if (existing) return existing;
  if (area === 'response') warmUp('survey', 'response');
  else warmUp(area);
  const task = waitForReady(area).then(() => {
    readyUntil.set(area, Date.now() + 60_000);
  }).finally(() => pending.delete(area));
  pending.set(area, task);
  return task;
}

function areaFor(path: string): Area {
  if (path.startsWith('/api/auth')) return 'auth';
  if (path.startsWith('/api/responses')) return 'response';
  return 'survey';
}

function connectionError(method: string, status = 0, path = ''): ApiError {
  const readOnly = method === 'GET' || path === '/api/auth/login';
  return new ApiError(status, 'CONNECTION_ERROR', readOnly
    ? 'SurveyHub is temporarily unavailable. Please try again.'
    : 'The connection was interrupted. The request may have been processed. Check the result before submitting again.');
}

async function request(path: string, method = 'GET', data?: unknown, token?: string): Promise<Response> {
  const area = areaFor(path);
  await prepare(area);
  const headers: Record<string, string> = {};
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(base + path, { method, headers, body: data === undefined ? undefined : JSON.stringify(data), signal: AbortSignal.timeout(REQUEST_TIMEOUT) });
  } catch {
    readyUntil.delete(area);
    throw connectionError(method, 0, path);
  }
  if (transient(response.status)) {
    readyUntil.delete(area);
    throw connectionError(method, response.status, path);
  }
  if (!response.ok) {
    let error: { code?: string; message?: string; title?: string } = {};
    try { error = await response.json(); } catch { /* Some gateway errors have no JSON body. */ }
    if (response.status === 401 && token) window.dispatchEvent(new Event('surveyhub:unauthorized'));
    throw new ApiError(response.status, error.code || 'HTTP_ERROR', error.message || error.title || `Request failed (HTTP ${response.status}).`);
  }
  // Render may respond with an HTML startup page instead of the API payload.
  const expected = path.endsWith('/export') ? 'text/csv' : 'application/json';
  if (response.status !== 204 && !response.headers.get('content-type')?.includes(expected)) {
    readyUntil.delete(area);
    throw connectionError(method, response.status, path);
  }
  return response;
}
async function json<T>(path: string, method = 'GET', data?: unknown, token?: string): Promise<T> {
  const response = await request(path, method, data, token);
  try { return await response.json() as T; }
  catch { readyUntil.delete(areaFor(path)); throw connectionError(method, response.status, path); }
}
const surveyPath = (id: string) => `/api/surveys/${encodeURIComponent(id)}`;
const responsePath = (id: string) => `/api/responses/surveys/${encodeURIComponent(id)}`;
export const api = {
  prepare,
  warmUp,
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
