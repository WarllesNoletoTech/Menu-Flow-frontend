'use client';

import { AlertCircle, ArrowLeft, ArrowRight, Check, Circle, Info, Inbox, X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { isOutsideDialog, openModal } from '../../lib/modal-lifecycle';

export function PageHeader({ title, description, actions, className = '' }: {
  title: string; description?: string; actions?: ReactNode; className?: string;
}) {
  return (
    <header className={`mf-page-heading flex min-w-0 flex-wrap items-end justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-text-primary sm:text-[2rem]">{title}</h1>
        {description && <p className="mt-1 max-w-[65ch] text-sm leading-relaxed text-text-secondary">{description}</p>}
      </div>
      {actions && <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({ title, description, actions, children, className = '' }: {
  title?: string; description?: string; actions?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`mf-panel min-w-0 p-4 sm:p-5 ${className}`}>
      {(title || description || actions) && (
        <header className="mf-panel-heading mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            {title && <h2 className="text-base font-extrabold text-text-primary sm:text-lg">{title}</h2>}
            {description && <p className="mt-1 text-sm leading-relaxed text-text-secondary">{description}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export function MetricCard({ label, value, icon, detail, className = '' }: {
  label: string; value: ReactNode; icon?: ReactNode; detail?: ReactNode; className?: string;
}) {
  return (
    <div className={`mf-card mf-metric-card min-w-0 space-y-2 px-4 py-4 sm:px-5 ${className}`}>
      <div className="mf-metric-heading flex min-h-10 items-center gap-2.5">
        {icon && <span className="mf-icon-box" aria-hidden>{icon}</span>}
        <p className="text-sm font-medium leading-snug text-text-secondary">{label}</p>
      </div>
      <p className="mf-metric-value break-words font-heading text-2xl font-extrabold tabular-nums tracking-tight text-text-primary sm:text-[1.7rem]">{value}</p>
      {detail && <div className="text-xs leading-relaxed text-text-secondary">{detail}</div>}
    </div>
  );
}

type StatusTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';
const toneClass = {
  neutral: 'bg-background text-text-secondary',
  success: 'bg-success/10 text-success',
  warning: 'bg-gold/20 text-warning',
  danger: 'bg-danger/10 text-danger',
  info: 'bg-info/10 text-info',
};
const toneIcons = { neutral: Circle, success: Check, warning: AlertCircle, danger: X, info: Info };
export function StatusBadge({ children, tone = 'neutral' }: { children: ReactNode; tone?: StatusTone }) {
  const Icon = toneIcons[tone];
  return <span className={`mf-status-badge inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${toneClass[tone]}`}><Icon aria-hidden size={13} className="shrink-0" />{children}</span>;
}

export function EmptyState({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="mf-empty-state grid min-h-32 place-items-center px-4 py-7 text-center"><div className="max-w-sm space-y-2"><span className="mf-icon-box mx-auto" aria-hidden><Inbox size={20} /></span><h3 className="font-bold">{title}</h3>{description && <p className="text-sm text-text-secondary">{description}</p>}{action}</div></div>;
}

export function ErrorState({ description, retry }: { description: string; retry?: () => void }) {
  return <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-danger/20 bg-danger/10 px-4 py-3 text-sm text-danger"><AlertCircle size={18} className="shrink-0" aria-hidden /><p>{description}</p>{retry && <button type="button" className="mf-button" onClick={retry}>Tentar novamente</button>}</div>;
}

export function LoadingState({ label = 'Carregando', blocks = 3 }: { label?: string; blocks?: number }) {
  return <div role="status" className="grid grid-cols-1 gap-3 sm:grid-cols-3"><span className="sr-only">{label}</span>{Array.from({ length: blocks }, (_, index) => <span className="mf-skeleton block h-24" key={index} aria-hidden />)}</div>;
}

export function DataTable({ caption, className = '', children }: { caption: string; className?: string; children: ReactNode }) {
  return <div className="mf-table-scroll min-w-0 max-w-full overflow-x-auto rounded-xl border border-border" tabIndex={0} role="region" aria-label={caption}><table className={`w-full text-left text-sm [&_th]:whitespace-nowrap [&_td]:px-3 [&_td]:py-3 [&_th]:px-3 [&_th]:py-3 [&_tbody_tr]:border-t ${className}`}><caption className="sr-only">{caption}</caption>{children}</table></div>;
}

export function Pagination({ page, pages, onPageChange, label = 'Paginação' }: {
  page: number; pages: number; onPageChange: (page: number) => void; label?: string;
}) {
  if (pages < 2) return null;
  return <nav aria-label={label} className="flex flex-wrap items-center justify-end gap-2"><button className="mf-button" type="button" onClick={() => onPageChange(page - 1)} disabled={page <= 1} aria-label="Página anterior"><ArrowLeft size={16} /></button><span className="px-1 text-sm tabular-nums text-text-secondary">{page} de {pages}</span><button className="mf-button" type="button" onClick={() => onPageChange(page + 1)} disabled={page >= pages} aria-label="Próxima página"><ArrowRight size={16} /></button></nav>;
}

export function Dialog({ title, description, onClose, children, wide }: {
  title: string; description?: string; onClose: () => void; children: ReactNode; wide?: boolean;
}) {
  const target = useRef<HTMLDialogElement>(null);
  const closeCurrent = useRef(onClose);
  closeCurrent.current = onClose;
  const pressedBackdrop = useRef(false);
  const titleId = useId();
  useEffect(() => {
    const dialog = target.current;
    if (dialog) return openModal(dialog, () => closeCurrent.current());
  }, []);
  return <dialog ref={target} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}
    onPointerDown={(event) => { pressedBackdrop.current = event.target === event.currentTarget && isOutsideDialog(event.currentTarget.getBoundingClientRect(), event.clientX, event.clientY); }}
    onPointerCancel={() => { pressedBackdrop.current = false; }}
    onClick={(event) => {
      const outside = pressedBackdrop.current && event.target === event.currentTarget && isOutsideDialog(event.currentTarget.getBoundingClientRect(), event.clientX, event.clientY);
      pressedBackdrop.current = false;
      if (outside) onClose();
    }}
    className={`mf-dialog mf-panel min-w-0 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-x-hidden overflow-y-auto p-0 text-text-primary backdrop:bg-black/55 ${wide ? 'max-w-4xl' : 'max-w-lg'}`}><div className="p-4 sm:p-6"><header className="mf-dialog-heading mb-4 flex items-start justify-between gap-4"><div className="min-w-0"><h2 id={titleId} className="text-lg font-extrabold">{title}</h2>{description && <p className="mt-1 text-sm text-text-secondary">{description}</p>}</div><button type="button" className="mf-button shrink-0" aria-label="Fechar" onClick={onClose}><X size={18} aria-hidden /></button></header>{children}</div></dialog>;
}
