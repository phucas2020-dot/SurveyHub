import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, messageOf } from './services/api';
import type { Session } from './types';
import { Brand, Notice } from './components/shared';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Editor from './pages/Editor';
import Details from './pages/Details';
import PublicPage from './pages/Public';
import ResultsPage from './pages/Results';
import './style.css';

// A tab-scoped session: logout and expiry remove the token from storage.
const key = 'surveyhub.session';
function readSession(): Session | null {
  try {
    const session = JSON.parse(sessionStorage.getItem(key) || 'null') as Session | null;
    if (session?.token && session.user?.email && Date.parse(session.expiresAt) > Date.now()) return session;
    sessionStorage.removeItem(key);
  } catch { sessionStorage.removeItem(key); }
  return null;
}
function App() {
  const [path, setPath] = useState(window.location.pathname);
  const [session, setSession] = useState<Session | null>(readSession);
  const [expired, setExpired] = useState(false);
  const [profileError, setProfileError] = useState('');
  function navigate(next: string) { if (window.location.pathname !== next) window.history.pushState(null, '', next); setPath(next); window.scrollTo(0,0); }
  function logout(isExpired = false) { sessionStorage.removeItem(key); setSession(null); setExpired(isExpired); setProfileError(''); if (!window.location.pathname.startsWith('/s/')) navigate('/login'); }
  function login(value: Session) { sessionStorage.setItem(key, JSON.stringify(value)); setSession(value); setExpired(false); navigate('/'); }
  useEffect(() => { const pop = () => setPath(window.location.pathname); window.addEventListener('popstate', pop); return () => window.removeEventListener('popstate', pop); }, []);
  useEffect(() => { const invalid = () => logout(true); window.addEventListener('surveyhub:unauthorized', invalid); return () => window.removeEventListener('surveyhub:unauthorized', invalid); }, []);
  const token = session?.token;
  useEffect(() => {
    if (!session || !token) return;
    const remaining = Date.parse(session.expiresAt) - Date.now();
    if (remaining <= 0) { logout(true); return; }
    const timer = window.setTimeout(() => logout(true), remaining);
    let active = true;
    api.profile(token).then(user => { if (active) setSession(old => { if (!old || old.token !== token) return old; const updated = { ...old, user }; sessionStorage.setItem(key, JSON.stringify(updated)); return updated; }); }).catch(e => { if (active) setProfileError(messageOf(e)); });
    return () => { active = false; window.clearTimeout(timer); };
  }, [token, session?.expiresAt]);
  const publicMatch = /^\/s\/([^/]+)\/?$/.exec(path);
  useEffect(() => {
    if (publicMatch) return;
    if (!session && path !== '/login' && path !== '/register') { window.history.replaceState(null, '', '/login'); setPath('/login'); }
    else if (session && (path === '/login' || path === '/register')) { window.history.replaceState(null, '', '/'); setPath('/'); }
  }, [path, !!session]);
  if (publicMatch) return <PublicPage key={publicMatch[1]} code={publicMatch[1]}/>;
  if (!session) return <Auth key={path === '/register' ? 'register' : 'login'} register={path === '/register'} navigate={navigate} onLogin={login} expired={expired}/>;
  const detail = /^\/surveys\/([^/]+)(?:\/(edit|results))?\/?$/.exec(path);
  let content;
  if (path === '/surveys/new') content = <Editor key="new" token={session.token} navigate={navigate}/>;
  else if (detail) {
    const [, id, page] = detail;
    content = page === 'edit' ? <Editor key={path} id={id} token={session.token} navigate={navigate}/> : page === 'results' ? <ResultsPage key={path} id={id} token={session.token} navigate={navigate}/> : <Details key={path} id={id} token={session.token} navigate={navigate}/>;
  } else if (path === '/' || path === '/login' || path === '/register') content = <Dashboard token={session.token} navigate={navigate}/>;
  else content = <section className="panel empty"><h1>Page not found</h1><button onClick={() => navigate('/')}>Back to dashboard</button></section>;
  return <div className="workspace"><aside className="sidebar"><button className="brand-button" onClick={() => navigate('/')}><Brand/></button><p className="nav-label">WORKSPACE</p><nav aria-label="Workspace"><button className={path !== '/surveys/new' ? 'nav-active' : ''} onClick={() => navigate('/')}>▤ <span>My surveys</span></button><button className={path === '/surveys/new' ? 'nav-active' : ''} onClick={() => navigate('/surveys/new')}>＋ <span>Create survey</span></button></nav><div className="sidebar-bottom"><p className="nav-label">ACCOUNT</p><div className="profile"><span className="avatar">{session.user.email[0].toUpperCase()}</span><div><strong>Creator</strong><small title={session.user.email}>{session.user.email}</small></div></div><button className="logout" onClick={() => logout()}>↪ Sign out</button><small className="sidebar-foot">SurveyHub / AMD201</small></div></aside><main className="workspace-main">{profileError && <Notice>{profileError}</Notice>}{content}</main></div>;
}
createRoot(document.getElementById('root')!).render(<App/>);
