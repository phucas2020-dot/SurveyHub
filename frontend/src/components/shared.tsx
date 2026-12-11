import type { ReactNode } from 'react';
import type { Status } from '../types';
export type Navigate = (path: string) => void;
export function Brand() { return <span className="brand"><span className="brand-icon" aria-hidden="true">▥</span> SurveyHub<span className="brand-dot">.</span></span>; }
export function StatusBadge({ status }: { status: Status }) { return <span className={`status ${status}`}><span aria-hidden="true">●</span> {status}</span>; }
export function Notice({ children, success = false }: { children: ReactNode; success?: boolean }) { return <div className={`notice ${success ? 'success' : 'error'}`} role={success ? 'status' : 'alert'}>{children}</div>; }
export function Loading() { return <div className="panel loading" role="status">Loading… If the server is starting, this may take a minute.</div>; }
export function PageError({ error, retry }: { error: string; retry?: () => void }) { return <div className="panel"><Notice>{error}</Notice>{retry && <button className="secondary" onClick={retry}>Try again</button>}</div>; }
export function Heading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description?: string; action?: ReactNode }) { return <header className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{description && <p className="muted">{description}</p>}</div>{action}</header>; }
export const dateLabel = (value: string) => new Date(value).toLocaleString();
