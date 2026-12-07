'use client';

import { ArrowUpRight, ChevronDown, CircleUserRound, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { roleLabel } from '../../lib/auth';
import { useAuth } from '../AuthProvider';
import { userMenuItems } from '../dashboard/config';

export function UserMenu({ returnTo = '/', audience = 'staff', signInLabel = 'Entrar' }: { returnTo?: string; audience?: 'staff' | 'customer'; signInLabel?: string }) {
  const auth = useAuth();
  const customerAudience = audience === 'customer';
  const user = customerAudience ? auth.customerUser : auth.user;
  const loading = customerAudience ? auth.customerLoading : auth.loading;
  const logout = customerAudience ? auth.logoutCustomer : auth.logout;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    const close = (event: MouseEvent) => { if (!menu.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  if (loading) return <span role="status" aria-label="Verificando sessão" className="inline-block h-11 w-[6.5rem] animate-pulse rounded-full bg-background" />;
  if (!user) {
    const loginPath = customerAudience ? '/cliente/login' : '/login';
    return <Link className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-background px-3 text-xs font-bold text-text-primary hover:border-primary/50 sm:px-4 sm:text-sm" href={`${loginPath}?returnTo=${encodeURIComponent(returnTo)}`}><CircleUserRound size={16} aria-hidden="true" />{signInLabel}</Link>;
  }

  const firstName = user.name?.trim().split(' ')[0] || 'Conta';
  const initial = firstName.charAt(0).toUpperCase();
  const items = userMenuItems(user.role).filter((item) => !(user.role === 'EMPLOYEE' && ['/funcionario/mesas', '/funcionario/instalar-app'].includes(item.href) && !user.permissions?.includes('TABLES_VIEW') && !['KITCHEN','BAR','CASHIER'].includes(user.employeePosition ?? '')));

  function navigateMenu(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    if (!controls.length) return;
    const current = controls.indexOf(document.activeElement as HTMLElement);
    const next = current === -1 ? (event.key === 'ArrowDown' ? 0 : controls.length - 1) : (current + (event.key === 'ArrowDown' ? 1 : -1) + controls.length) % controls.length;
    controls[next]?.focus();
  }

  return (
    <div className="relative w-fit" ref={menu} onKeyDown={navigateMenu}>
      <button ref={trigger} type="button" aria-label={`Menu de ${firstName}`} aria-haspopup="menu" aria-controls={open ? menuId : undefined} aria-expanded={open} onClick={() => setOpen((value) => !value)} className="flex min-h-11 max-w-[6.25rem] items-center gap-2 rounded-full border border-border bg-surface px-1.5 pr-3 text-left hover:border-primary/50 sm:max-w-[10rem]">
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sidebar text-xs font-bold text-white" aria-hidden="true">{initial}</span>
        <strong className="min-w-0 truncate text-sm text-text-primary">{firstName}</strong>
        <ChevronDown className={`size-4 shrink-0 text-text-secondary transition ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div id={menuId} role="menu" className="mf-popover mf-user-popover absolute right-0 top-full z-[60] mt-2 w-64 max-w-[calc(100vw-2.5rem)] overflow-y-auto rounded-2xl border border-border bg-surface text-text-primary shadow-soft">
          <div className="flex min-w-0 items-center gap-3 border-b border-border bg-background p-3.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sidebar text-sm font-bold text-white" aria-hidden="true">{initial}</span>
            <div className="min-w-0"><b className="block truncate text-sm">{user.name}</b><span className="mt-0.5 block truncate text-xs text-text-secondary">{roleLabel[user.role]}</span></div>
          </div>
          <div className="p-1.5">
            {items.map((item) => <Link role="menuitem" key={item.href} href={item.href} onClick={() => setOpen(false)} className="flex min-h-11 items-center justify-between gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-background"><span>{item.label}</span><ArrowUpRight className="size-4 shrink-0 text-text-secondary" aria-hidden="true" /></Link>)}
            <button type="button" role="menuitem" className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold text-danger hover:bg-danger/10" onClick={() => { logout(); setOpen(false); router.replace(returnTo); }}><LogOut size={16} aria-hidden="true" /> Sair da conta</button>
          </div>
        </div>
      )}
    </div>
  );
}
