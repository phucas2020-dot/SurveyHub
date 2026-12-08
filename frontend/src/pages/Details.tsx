import { useEffect, useState } from 'react';
import type { Survey } from '../types';
import { api, messageOf } from '../services/api';
import { Heading, Loading, Notice, PageError, StatusBadge, dateLabel, type Navigate } from '../components/shared';
export default function Details({ id, token, navigate }: { id: string; token: string; navigate: Navigate }) {
  const [survey, setSurvey] = useState<Survey>(); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false); const [retry, setRetry] = useState(0);
  useEffect(() => { let active = true; setError(''); api.get(id, token).then(s => { if (active) setSurvey(s); }).catch(e => { if (active) setError(messageOf(e)); }); return () => { active = false; }; }, [id, token, retry]);
  // Results are likely to be opened from a published or closed survey.
  useEffect(() => {
    if (survey && survey.status !== 'draft') api.warmUp('survey', 'response');
  }, [survey?.id, survey?.status]);
  async function action(kind: 'publish' | 'close' | 'delete') {
    if (kind === 'delete' && !window.confirm('Delete this draft permanently?')) return;
    if (kind === 'close' && !window.confirm('Close this survey? It cannot be reopened, and no new responses will be accepted.')) return;
    if (kind === 'publish' && !window.confirm('Publish this survey? Its questions cannot be edited afterward.')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if (kind === 'delete') { await api.remove(id, token); navigate('/'); return; }
      setSurvey(await (kind === 'publish' ? api.publish(id, token) : api.close(id, token)));
      setNotice(kind === 'publish' ? 'Survey published. Your share link is ready.' : 'Survey closed. Existing results are retained.');
    } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  }
  if (!survey) return error ? <PageError error={error} retry={() => setRetry(n => n + 1)}/> : <Loading/>;
  const shareUrl = survey.shareCode ? `${window.location.origin}/s/${encodeURIComponent(survey.shareCode)}` : '';
  async function copyLink() { try { await navigator.clipboard.writeText(shareUrl); setNotice('Link copied.'); setError(''); } catch { setError('Could not copy automatically. Select and copy the link below.'); } }
  return <><Heading eyebrow="WORKSPACE / SURVEY DETAILS" title={survey.title} description={`${survey.type === 'poll' ? 'Poll' : 'Survey'} · Created ${dateLabel(survey.createdAt)}`} action={<button className="secondary" onClick={() => navigate('/')}>← My surveys</button>}/>{error && <Notice>{error}</Notice>}{notice && <Notice success>{notice}</Notice>}<section className="panel stack"><div className="section-head"><StatusBadge status={survey.status}/><span className="muted">{survey.questions.length} question(s)</span></div><p className="preserve">{survey.description || 'No description provided.'}</p><div className="actions">{survey.status === 'draft' && <><button disabled={busy} onClick={() => action('publish')}>Publish survey</button><button disabled={busy} className="secondary" onClick={() => navigate(`/surveys/${id}/edit`)}>Edit draft</button><button disabled={busy} className="danger" onClick={() => action('delete')}>Delete draft</button></>}{survey.status === 'published' && <button disabled={busy} className="danger" onClick={() => action('close')}>Close survey</button>}{survey.status !== 'draft' && <button disabled={busy} onClick={() => navigate(`/surveys/${id}/results`)}>View results</button>}</div></section>{survey.status === 'published' && shareUrl && <section className="panel stack"><h2>Share your survey</h2><p className="muted">Anyone with this link can respond anonymously. No account required.</p><div className="share-row"><input aria-label="Public survey link" readOnly value={shareUrl} onFocus={e => e.target.select()}/><button onClick={copyLink}>Copy link</button><a className="button secondary" href={shareUrl} target="_blank" rel="noreferrer">Open link ↗</a></div></section>}{survey.status === 'closed' && <Notice success>This survey is closed. New responses are disabled.</Notice>}<section className="panel stack"><h2>Questions</h2>{survey.questions.map((q,i) => <div className="question-preview" key={q.id}><p className="eyebrow">QUESTION {i + 1} · {q.type}</p><h3>{q.text} {q.required && <span className="required">*</span>}</h3>{q.type === 'choice' ? q.options.map(o => <p className="preview-choice" key={o.id}>○ {o.text}</p>) : <p className="muted">Free-text answer</p>}</div>)}</section></>;
}
