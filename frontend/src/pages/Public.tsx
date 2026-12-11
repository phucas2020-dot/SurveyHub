import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, messageOf } from '../services/api';
import type { Answer, PublicSurvey, SubmitResult } from '../types';
import { Brand, Loading, Notice, PageError } from '../components/shared';
export default function PublicPage({ code }: { code: string }) {
  const [survey, setSurvey] = useState<PublicSurvey>(); const [values, setValues] = useState<Record<string,string>>({}); const [error, setError] = useState(''); const [state, setState] = useState<'loading' | 'ready' | 'closed' | 'missing' | 'error'>('loading'); const [result, setResult] = useState<SubmitResult>(); const [busy, setBusy] = useState(false); const [retry, setRetry] = useState(0);
  function publicError(e: unknown) { if (e instanceof ApiError && (e.code === 'SURVEY_CLOSED' || e.status === 409)) setState('closed'); else if (e instanceof ApiError && e.status === 404) setState('missing'); else { setError(messageOf(e)); setState('error'); } }
  useEffect(() => { let active = true; setState('loading'); api.warmUp('survey', 'response'); api.publicSurvey(code).then(s => { if (active) { setSurvey(s); setState('ready'); } }).catch(e => { if (active) publicError(e); }); return () => { active = false; }; }, [code, retry]);
  // Start the response service while the respondent reads the survey.
  useEffect(() => {
    if (state === 'ready') void api.prepare('response').catch(() => {});
  }, [state, code]);
  async function submit(event: FormEvent) {
    event.preventDefault(); if (!survey || busy) return; setError('');
    const answers: Answer[] = [];
    for (const question of survey.questions) {
      const value = (values[question.id] || '').trim();
      if (!value) { if (question.required) { setError(`Please answer: ${question.text}`); return; } continue; }
      if (question.type === 'choice') answers.push({ questionId: question.id, optionId: value });
      else answers.push({ questionId: question.id, answerText: value });
    }
    setBusy(true);
    try { setResult(await api.submit(code, answers)); } catch (e) { if (e instanceof ApiError && (e.status === 409 || e.status === 404)) publicError(e); else setError(messageOf(e)); } finally { setBusy(false); }
  }
  return <div className="public-shell"><header className="public-header"><Brand/><span className="muted">Anonymous response</span></header><main className="public-content">{state === 'loading' ? <Loading/> : state === 'closed' ? <div className="panel empty"><h1>Survey closed</h1><p>This survey is no longer accepting responses.</p></div> : state === 'missing' ? <div className="panel empty"><h1>Survey not found</h1><p>The link is invalid or the survey is not published.</p></div> : state === 'error' ? <PageError error={error} retry={() => setRetry(n => n + 1)}/> : result ? <section className="panel empty"><div className="success-symbol">✓</div><h1>Thank you!</h1><p>Your response was submitted successfully.</p><p className="muted small">Response ID: {result.id}</p></section> : survey && <><section className="panel public-title"><p className="eyebrow">{survey.type} · {survey.questions.length} question(s)</p><h1>{survey.title}</h1><p className="preserve">{survey.description}</p><p className="muted small">Your response is anonymous. * Required question</p></section><form className="stack" onSubmit={submit}><fieldset className="form-fieldset" disabled={busy}>{survey.questions.map((q,i) => <section className="panel stack" key={q.id}><p className="eyebrow">QUESTION {i + 1}</p><h2>{q.text} {q.required && <span className="required">*</span>}</h2>{q.type === 'choice' ? <><div role="group" aria-label={q.text}>{q.options.map(o => <label className={`choice ${values[q.id] === o.id ? 'selected' : ''}`} key={o.id}><input type="radio" name={q.id} required={q.required} checked={values[q.id] === o.id} onChange={() => setValues(old => ({ ...old, [q.id]: o.id }))}/>{o.text}</label>)}</div>{!q.required && values[q.id] && <button type="button" className="link" onClick={() => setValues(old => ({ ...old, [q.id]: '' }))}>Clear answer</button>}</> : <label>Your answer<textarea required={q.required} rows={4} maxLength={1000} value={values[q.id] || ''} onChange={e => setValues(old => ({ ...old, [q.id]: e.target.value }))}/></label>}</section>)}{error && <Notice>{error}</Notice>}<button type="submit" disabled={busy}>{busy ? 'Connecting / submitting…' : 'Submit response'}</button></fieldset></form></>}</main><footer>Powered by SurveyHub • Poll & Survey Builder</footer></div>;
}
