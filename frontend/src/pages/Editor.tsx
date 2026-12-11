import { useEffect, useState, type FormEvent } from 'react';
import { api, messageOf } from '../services/api';
import type { QuestionInput, SurveyInput, SurveyType } from '../types';
import { Heading, Loading, Notice, PageError, type Navigate } from '../components/shared';

const blankQuestion = (): QuestionInput => ({ text: '', type: 'choice', required: true, options: [{ text: '' }, { text: '' }] });
const empty = (): SurveyInput => ({ title: '', description: '', type: 'survey', questions: [blankQuestion()] });
function validate(input: SurveyInput): string {
  if (!input.title.trim() || input.title.trim().length > 100) return 'Enter a title of 1–100 characters.';
  if (input.description.length > 500 || input.questions.length < 1 || input.questions.length > 20) return 'Check description and question limits.';
  if (input.type === 'poll' && (input.questions.length !== 1 || input.questions[0].type !== 'choice' || !input.questions[0].required)) return 'A poll requires one mandatory choice question.';
  for (const [index, q] of input.questions.entries()) {
    if (!q.text.trim() || q.text.trim().length > 200) return `Question ${index + 1}: enter 1–200 characters.`;
    if (q.type === 'choice') {
      const options = q.options.map(o => o.text.trim());
      if (options.length < 2 || options.length > 10 || options.some(o => !o || o.length > 100)) return `Question ${index + 1}: enter 2–10 options of 1–100 characters.`;
      if (new Set(options.map(o => o.toLowerCase())).size !== options.length) return `Question ${index + 1}: options must be unique.`;
    }
  }
  return '';
}
export default function Editor({ id, token, navigate }: { id?: string; token: string; navigate: Navigate }) {
  const [input, setInput] = useState<SurveyInput>(empty);
  const [loading, setLoading] = useState(!!id);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!id) return;
    let active = true; setLoading(true); setLoadError('');
    api.get(id, token).then(s => { if (!active) return; if (s.status !== 'draft') { setLoadError('Only draft surveys can be edited.'); return; } setInput({ type: s.type, title: s.title, description: s.description, questions: s.questions }); }).catch(e => { if (active) setLoadError(messageOf(e)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, token, retry]);
  function changeType(type: SurveyType) {
    if (type === input.type) return;
    if (type === 'poll' && input.questions.length > 1 && !window.confirm('A poll can contain only one question. Keep the first question?')) return;
    setInput(old => ({ ...old, type, questions: type === 'poll' ? [{ ...old.questions[0], type: 'choice', required: true, options: old.questions[0].options.length >= 2 ? old.questions[0].options : blankQuestion().options }] : old.questions }));
  }
  function updateQuestion(index: number, patch: Partial<QuestionInput>) { setInput(old => ({ ...old, questions: old.questions.map((q, i) => i === index ? { ...q, ...patch } : q) })); }
  async function save(event: FormEvent) {
    event.preventDefault(); setError(''); const issue = validate(input); if (issue) { setError(issue); return; }
    setBusy(true);
    const payload = { ...input, title: input.title.trim(), description: input.description.trim(), questions: input.questions.map(q => ({ ...q, text: q.text.trim(), options: q.type === 'choice' ? q.options.map(o => ({ ...o, text: o.text.trim() })) : [] })) };
    try { const result = id ? await api.update(id, payload, token) : await api.create(payload, token); navigate(`/surveys/${result.id}`); }
    catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  }
  if (loading) return <Loading/>;
  if (loadError) return <PageError error={loadError} retry={() => setRetry(n => n + 1)}/>;
  return <><Heading eyebrow="WORKSPACE / BUILDER" title={id ? 'Edit draft' : 'Create a survey'} description="Design your questions. Save a draft before publishing." action={<button className="secondary" onClick={() => navigate(id ? `/surveys/${id}` : '/')}>Cancel</button>}/><form onSubmit={save} className="stack"><fieldset disabled={busy} className="form-fieldset"><section className="panel stack"><h2>Survey details</h2><div className="type-picker">{(['poll', 'survey'] as const).map(type => <button key={type} type="button" className={`type-card ${input.type === type ? 'selected' : ''}`} onClick={() => changeType(type)}><strong>{type === 'poll' ? 'Quick poll' : 'Survey'}</strong><span>{type === 'poll' ? 'One required choice question' : 'Multiple questions, choice or text'}</span></button>)}</div><label>Title<input required maxLength={100} value={input.title} placeholder="e.g. Student experience" onChange={e => setInput({ ...input, title: e.target.value })}/></label><label>Description (optional)<textarea maxLength={500} rows={3} value={input.description} onChange={e => setInput({ ...input, description: e.target.value })}/></label></section>{input.questions.map((q, index) => <section className="panel stack" key={q.id || `new-${index}`}><div className="section-head"><h2>Question {index + 1}</h2>{input.type === 'survey' && <button className="danger ghost" type="button" disabled={input.questions.length === 1} onClick={() => setInput(old => ({ ...old, questions: old.questions.filter((_, i) => i !== index) }))}>Remove</button>}</div><label>Question text<input required maxLength={200} value={q.text} onChange={e => updateQuestion(index, { text: e.target.value })}/></label><div className="form-grid"><label>Question type<select disabled={input.type === 'poll'} value={q.type} onChange={e => { const type = e.target.value as QuestionInput['type']; updateQuestion(index, { type, options: type === 'choice' ? blankQuestion().options : [] }); }}><option value="choice">Single choice</option><option value="text">Text answer</option></select></label><label className="check-label"><input type="checkbox" disabled={input.type === 'poll'} checked={q.required} onChange={e => updateQuestion(index, { required: e.target.checked })}/> Required question</label></div>{q.type === 'choice' && <div className="stack"><h3>Answer choices</h3>{q.options.map((o, oi) => <div className="option-editor" key={o.id || `option-${oi}`}><span className="radio-symbol"/><input aria-label={`Question ${index + 1}, option ${oi + 1}`} required maxLength={100} placeholder={`Option ${oi + 1}`} value={o.text} onChange={e => updateQuestion(index, { options: q.options.map((item, j) => j === oi ? { ...item, text: e.target.value } : item) })}/><button type="button" className="secondary" disabled={q.options.length <= 2} onClick={() => updateQuestion(index, { options: q.options.filter((_, j) => j !== oi) })}>Remove</button></div>)}<button type="button" className="secondary" disabled={q.options.length >= 10} onClick={() => updateQuestion(index, { options: [...q.options, { text: '' }] })}>＋ Add option</button></div>}</section>)}{input.type === 'survey' && <button type="button" className="add-question" disabled={input.questions.length >= 20} onClick={() => setInput(old => ({ ...old, questions: [...old.questions, blankQuestion()] }))}>＋ Add question ({input.questions.length}/20)</button>}{error && <Notice>{error}</Notice>}<div className="actions"><button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save draft'}</button></div></fieldset></form></>;
}
