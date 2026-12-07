import { useEffect, useState } from 'react';
import { api, messageOf } from '../services/api';
import type { Survey, Status } from '../types';
import { Heading, Loading, Notice, PageError, StatusBadge, dateLabel, type Navigate } from '../components/shared';
export default function Dashboard({ token, navigate }: { token: string; navigate: Navigate }) {
  const [items, setItems] = useState<Survey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Status | 'all'>('all');
  const [search, setSearch] = useState('');
  const [version, setVersion] = useState(0);
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function change(survey: Survey, action: 'publish' | 'close' | 'delete') {
    const prompts = { publish: 'Publish this survey? Its questions will be locked.', close: 'Close this survey permanently?', delete: 'Delete this draft permanently?' };
    if (busy || !window.confirm(prompts[action])) return;
    setBusy(true); setActionError(''); setNotice('');
    try {
      if (action === 'delete') { await api.remove(survey.id, token); setItems(old => old.filter(s => s.id !== survey.id)); }
      else { const updated = await (action === 'publish' ? api.publish(survey.id, token) : api.close(survey.id, token)); setItems(old => old.map(s => s.id === updated.id ? updated : s)); }
      setNotice(action === 'delete' ? 'Draft deleted.' : action === 'publish' ? 'Survey published.' : 'Survey closed.');
    } catch (e) { setActionError(messageOf(e)); } finally { setBusy(false); }
  }
  async function copy(survey: Survey) {
    setActionError(''); setNotice('');
    try { await navigator.clipboard.writeText(`${window.location.origin}/s/${encodeURIComponent(survey.shareCode || '')}`); setNotice('Public link copied.'); }
    catch { setActionError('Could not copy automatically. Open Details to copy the link manually.'); }
  }
  useEffect(() => { let active = true; setLoading(true); setError(''); api.list(token).then(data => { if (active) setItems(data); }).catch(e => { if (active) setError(messageOf(e)); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [token, version]);
  const shown = items.filter(s => (filter === 'all' || s.status === filter) && s.title.toLowerCase().includes(search.toLowerCase()));
  return <><Heading eyebrow="WORKSPACE / OVERVIEW" title="My surveys" description="Create, publish and track all your polls and surveys." action={<button onClick={() => navigate('/surveys/new')}>＋ Create survey</button>}/>{loading ? <Loading/> : error ? <PageError error={error} retry={() => setVersion(v => v + 1)}/> : <><div className="stats">{(['all', 'draft', 'published', 'closed'] as const).map(s => <button key={s} className={`stat ${filter === s ? 'active' : ''}`} onClick={() => setFilter(s)}><small>{s === 'all' ? 'All surveys' : s}</small><strong>{s === 'all' ? items.length : items.filter(i => i.status === s).length}</strong></button>)}</div><section className="panel">{actionError && <Notice>{actionError}</Notice>}{notice && <Notice success>{notice}</Notice>}<div className="section-head"><h2>Survey library</h2><input aria-label="Search surveys" placeholder="Search by title…" value={search} onChange={e => setSearch(e.target.value)}/></div>{shown.length === 0 ? <div className="empty"><h3>{items.length === 0 ? 'Create your first survey' : 'No matching surveys'}</h3><p className="muted">{items.length === 0 ? 'A good conversation starts with a question.' : 'Change your search or status filter.'}</p>{items.length === 0 && <button onClick={() => navigate('/surveys/new')}>Create survey</button>}</div> : <div className="survey-list">{shown.map(s => <article key={s.id} className="survey-row"><div className="survey-symbol" aria-hidden="true">{s.type === 'poll' ? '▥' : '☷'}</div><div className="survey-info"><h3>{s.title}</h3><p>{s.type} · {s.questions.length} question(s) · {dateLabel(s.createdAt)}</p></div><StatusBadge status={s.status}/><button className="secondary" onClick={() => navigate(`/surveys/${s.id}`)}>Details →</button>{s.status === 'draft' && <><button className="secondary" onClick={() => navigate(`/surveys/${s.id}/edit`)}>Edit</button><button disabled={busy} className="secondary" onClick={() => change(s, 'publish')}>Publish</button><button disabled={busy} className="danger ghost" onClick={() => change(s, 'delete')}>Delete</button></>}{s.status === 'published' && <><button className="secondary" disabled={!s.shareCode} onClick={() => copy(s)}>Copy link</button><button disabled={busy} className="danger ghost" onClick={() => change(s, 'close')}>Close</button></>}{s.status !== 'draft' && <button className="secondary" onClick={() => navigate(`/surveys/${s.id}/results`)}>Results</button>}</article>)}</div>}</section><Notice success>Only surveys belonging to your signed-in account are listed.</Notice></>}</>;
}
