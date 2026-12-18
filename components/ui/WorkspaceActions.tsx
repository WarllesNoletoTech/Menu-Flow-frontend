import Link from 'next/link';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type Action = { href: string; title: string; detail?: ReactNode; icon: LucideIcon };
export function WorkspaceActions({ actions, label }: { actions: Action[]; label: string }) {
  return <nav aria-label={label} className="mf-workspace-actions">
    {actions.map(({ href, title, detail, icon: Icon }) => <Link href={href} key={href} className="mf-workspace-action focus-visible:outline-2 focus-visible:outline-success">
      <span className="mf-icon-box"><Icon size={20} aria-hidden /></span>
      <span className="min-w-0 flex-1"><strong className="block text-sm font-semibold">{title}</strong>{detail != null && <span className="mt-1 block text-xs leading-relaxed text-text-secondary">{detail}</span>}</span>
      <ChevronRight size={16} className="shrink-0 text-text-secondary" aria-hidden />
    </Link>)}
  </nav>;
}
