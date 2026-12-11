import { useEffect, useState, type FormEvent } from 'react';
import { api, messageOf } from '../services/api';
import type { Session } from '../types';
import { Brand, Notice, type Navigate } from '../components/shared';

export default function Auth({ register, navigate, onLogin, expired }: { register: boolean; navigate: Navigate; onLogin: (session: Session) => void; expired: boolean }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(false);
  const [connecting, setConnecting] = useState(true);
  useEffect(() => {
    let active = true;
    // Wake SurveyService while the creator signs in, not after login.
    api.warmUp('auth', 'survey');
    api.prepare('auth').catch(() => { /* Submit can retry the readiness check. */ })
      .finally(() => { if (active) setConnecting(false); });
    return () => { active = false; };
  }, []);
  async function submit(event: FormEvent) {
    event.preventDefault(); if (busy) return; setError('');
    if (password.length < 8 || password.length > 128) { setError('Password must be 8–128 characters.'); return; }
    if (register && password !== confirm) { setError('Passwords do not match.'); return; }
    setBusy(true);
    try {
      if (register) { await api.register(email.trim().toLowerCase(), password); setCreated(true); }
      else { onLogin(await api.login(email.trim().toLowerCase(), password)); }
    } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  }
  return <div className="auth-layout"><section className="auth-intro"><Brand/><div><p className="eyebrow">POLL & SURVEY BUILDER</p><h1>Ask better questions.<br/>Make better decisions.</h1><p>Build polls and surveys, share them with anyone, and understand every response.</p><div className="intro-steps"><span>01 / Create</span><span>02 / Share</span><span>03 / Discover</span></div></div><small>SurveyHub • AMD201</small></section><main className="auth-form-wrap"><div className="auth-form"><p className="eyebrow">YOUR WORKSPACE</p><h1>{register ? 'Create your account' : 'Welcome back'}</h1><p className="muted">{register ? 'Start collecting meaningful feedback.' : 'Sign in to manage your surveys.'}</p>{connecting && <p className="muted small" role="status">Connecting to SurveyHub. The server may need a minute to start.</p>}{expired && !register && <Notice>Your session expired. Please sign in again.</Notice>}{created ? <><Notice success>Account created successfully. You can now sign in.</Notice><button onClick={() => navigate('/login')}>Go to sign in</button></> : <form onSubmit={submit} className="stack">{error && <Notice>{error}</Notice>}<label>Email address<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" /></label><label>Password<input type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={8} maxLength={128} required value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" /></label>{register && <label>Confirm password<input type="password" autoComplete="new-password" required value={confirm} onChange={e => setConfirm(e.target.value)} /></label>}<button disabled={busy} type="submit">{busy ? 'Connecting / processing…' : register ? 'Create account' : 'Sign in'}</button></form>}<p className="muted">{register ? 'Already have an account?' : 'New to SurveyHub?'} <button className="link" onClick={() => navigate(register ? '/login' : '/register')}>{register ? 'Sign in' : 'Create an account'}</button></p></div></main></div>;
}
