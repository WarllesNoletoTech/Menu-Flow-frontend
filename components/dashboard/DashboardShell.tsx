'use client';
import {canVisit} from '../../lib/auth';

import Link from 'next/link';
import {
  ArrowUpRight, Bell, BookOpen, CalendarClock, ChartNoAxesCombined, ChevronDown, ChevronRight,
  CreditCard, Image, LayoutDashboard, LogOut, MapPin, Menu, MessageCircle, Moon, PanelLeftClose,
  PanelLeftOpen, ReceiptText, Settings, Smartphone, Store, Sun, Tags, Truck, UserRound, Users,
  UtensilsCrossed, X,
} from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { roleLabel, type Role } from '../../lib/auth';
import { useAuth } from '../AuthProvider';
import { BrandLogo } from '../BrandLogo';
import { DashboardNotifications } from '../notifications/DashboardNotifications';
import { DashboardProvider } from './DashboardContext';
import { dashboardMenus, panelNames, type DashboardItem } from './config';
import { acquireScrollLock } from '../../lib/modal-lifecycle';
import { useEntranceMotion } from '../ui/useEntranceMotion';

type Establishment = { name: string; slug?: string; open?: boolean; canAcceptOrdersNow?:boolean; acceptingOrders?: boolean; openingStatus?: { status: string } };
type Theme = 'light' | 'dark';

const PANEL_ROOT: Record<Role, string> = {
  SUPER_ADMIN: '/admin', RESTAURANT_ADMIN: '/empresa', EMPLOYEE: '/funcionario', CUSTOMER: '/cliente',
};

const NAV_GROUPS: Record<Role, Array<{ title: string; routes: string[] }>> = {
  SUPER_ADMIN: [
    { title: 'Plataforma', routes: ['/admin', '/admin/restaurantes', '/admin/pedidos', '/admin/entregadores', '/admin/usuarios'] },
    { title: 'Financeiro', routes: ['/admin/cobrancas', '/admin/taxa-de-desenvolvimento'] },
    { title: 'Operação', routes: ['/admin/suporte', '/admin/whatsapp', '/admin/integracoes', '/admin/notificacoes'] },
    { title: 'Configuração', routes: ['/admin/banners', '/admin/tipos-estabelecimento', '/admin/conta', '/'] },
  ],
  RESTAURANT_ADMIN: [
    { title: 'Operação', routes: ['/empresa', '/empresa/pedidos', '/empresa/entregadores', '/empresa/mesas', '/empresa/whatsapp', '/empresa/notificacoes'] },
    { title: 'Gestão', routes: ['/empresa/cardapio', '/empresa/funcionarios', '/empresa/clientes', '/empresa/marketing', '/empresa/estoque', '/empresa/despesas', '/empresa/alertas', '/empresa/faturamento', '/empresa/assinatura'] },
    { title: 'Configuração', routes: ['/empresa/horarios', '/empresa/dados', '/empresa/configuracoes', '/empresa/integracoes', '/empresa/suporte', '/empresa/instalar-app', '/empresa/conta'] },
  ],
  EMPLOYEE: [
    { title: 'Operação', routes: ['/funcionario', '/funcionario/mesas', '/funcionario/pedidos','/funcionario/estoque'] },
    { title: 'Conta', routes: ['/funcionario/instalar-app', '/funcionario/conta'] },
  ],
  CUSTOMER: [{ title: 'Cliente', routes: ['/cliente', '/cliente/pedidos', '/cliente/enderecos', '/cliente/conta', '/'] }],
};

function iconFor(href: string, role: Role) {
  if (href === PANEL_ROOT[role]) return LayoutDashboard;
  if (href.endsWith('/pedidos')) return ReceiptText;
  if (href.endsWith('/mesas')) return UtensilsCrossed;
  if (href.endsWith('/cardapio')) return BookOpen;
  if (href.endsWith('/restaurantes') || href.endsWith('/dados')) return Store;
  if (href.endsWith('/usuarios') || href.endsWith('/funcionarios') || href.endsWith('/clientes')) return Users;
  if (href.endsWith('/conta')) return UserRound;
  if (href.endsWith('/enderecos')) return MapPin;
  if (href.endsWith('/suporte')) return MessageCircle;
  if (href.endsWith('/whatsapp')) return MessageCircle;
  if (href.endsWith('/entregadores')||href.endsWith('/integracoes')) return Truck;
  if (href.endsWith('/notificacoes') || href.endsWith('/alertas')) return Bell;
  if (href.endsWith('/marketing')) return Tags;
  if (href.endsWith('/estoque')) return Store;
  if (href.endsWith('/despesas')) return ReceiptText;
  if (href.endsWith('/cobrancas') || href.endsWith('/assinatura')) return CreditCard;
  if (href.endsWith('/faturamento') || href.endsWith('/taxa-de-desenvolvimento')) return ChartNoAxesCombined;
  if (href.endsWith('/horarios')) return CalendarClock;
  if (href.endsWith('/banners')) return Image;
  if (href.endsWith('/tipos-estabelecimento')) return Tags;
  if (href.endsWith('/configuracoes')) return Settings;
  if (href.endsWith('/instalar-app')) return Smartphone;
  return ArrowUpRight;
}

function isCurrent(pathname: string, href: string, role: Role) {
  if (href === '/') return false;
  if (href === PANEL_ROOT[role]) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function readPreference(key: string) {
  try { return window.localStorage.getItem(key); } catch { return null; }
}

function savePreference(key: string, value: string) {
  try { window.localStorage.setItem(key, value); } catch { /* Disponível apenas quando o navegador permite armazenamento. */ }
}

export function DashboardShell({ role, children, establishment, extraItems = [], pendingOrders = 0, unreadBillingReports = 0 }: {
  role: Role; children: ReactNode; establishment?: Establishment | null; extraItems?: DashboardItem[];
  pendingOrders?: number; unreadBillingReports?: number;
}) {
  const auth = useAuth();
  const user = role === 'CUSTOMER' ? auth.customerUser : auth.user;
  const pathname = usePathname();
  const content = useRef<HTMLElement>(null);
  useEntranceMotion(content, pathname);
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [theme, setTheme] = useState<Theme>('light');
  const [profileOpen, setProfileOpen] = useState(false);
  const drawer = useRef<HTMLElement>(null);
  const profile = useRef<HTMLDivElement>(null);
  const mobileToggle = useRef<HTMLButtonElement>(null);
  const accountToggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const preference = readPreference('menu-flow-dashboard-theme');
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    setTheme(preference === 'light' || preference === 'dark' ? preference : media.matches ? 'dark' : 'light');
    setCollapsed(readPreference('menu-flow-dashboard-sidebar') === 'collapsed');
  }, []);

  const closeDrawer = useCallback((restoreFocus = true) => {
    setMobileOpen(false);
    if (restoreFocus) mobileToggle.current?.focus();
  }, []);

  useEffect(() => { setMobileOpen(false); setProfileOpen(false); }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const request = requestAnimationFrame(() => drawer.current?.querySelector<HTMLButtonElement>('[data-drawer-close]')?.focus());
    const releaseScroll = acquireScrollLock(document);
    const onKey = (event: KeyboardEvent) => {
      // The native dialog owns focus and Escape while displayed above the drawer.
      if (document.querySelector('dialog[open]')) return;
      if (event.key === 'Escape') closeDrawer();
      if (event.key !== 'Tab') return;
      const controls = Array.from(drawer.current?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? []).filter((control) => control.getClientRects().length > 0);
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    const desktop = window.matchMedia('(min-width: 1024px)');
    const onDesktop = () => { if (desktop.matches) closeDrawer(false); };
    document.addEventListener('keydown', onKey);
    desktop.addEventListener('change', onDesktop);
    return () => {
      cancelAnimationFrame(request);
      releaseScroll();
      document.removeEventListener('keydown', onKey);
      desktop.removeEventListener('change', onDesktop);
    };
  }, [mobileOpen, closeDrawer]);

  useEffect(() => {
    if (!profileOpen) return;
    const onPointer = (event: PointerEvent) => { if (!profile.current?.contains(event.target as Node)) setProfileOpen(false); };
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setProfileOpen(false); accountToggle.current?.focus(); } };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onEscape);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onEscape);
    };
  }, [profileOpen]);

  const groups = NAV_GROUPS[role].map(({ title, routes }) => ({
    title,
    entries: routes.flatMap((href) => {
      if(role==='EMPLOYEE'&&user&&!canVisit(user,href))return [];
      const entry = dashboardMenus[role].find((item) => item.href === href);
      return entry ? [entry] : [];
    }),
  }));
  if (extraItems.length) groups.push({ title: 'Acesso rápido', entries: extraItems });
  const current = groups.flatMap((group) => group.entries).find((item) => !item.external && isCurrent(pathname, item.href, role));
  const root = PANEL_ROOT[role];
  const outlet = establishment?.slug ? `/${establishment.slug}` : '/';
  const notifications = role === 'SUPER_ADMIN' || role === 'RESTAURANT_ADMIN' ? `${root}/notificacoes` : undefined;
  const initial = user?.name.trim().charAt(0).toUpperCase() || 'U';
  const acceptingOrders = establishment?.canAcceptOrdersNow ?? establishment?.acceptingOrders ?? establishment?.open;
  const receptionLabel = acceptingOrders ? 'Recebendo pedidos'
    : !establishment?.open ? 'Pedidos pausados'
    : establishment.openingStatus?.status === 'UNCONFIGURED' ? 'Horários não definidos'
    : 'Fora do horário';
  const switchTheme = () => {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    savePreference('menu-flow-dashboard-theme', next);
  };
  const switchSidebar = () => {
    const next = !collapsed;
    setCollapsed(next);
    savePreference('menu-flow-dashboard-sidebar', next ? 'collapsed' : 'expanded');
  };
  const logout = () => {
    if (role === 'CUSTOMER') auth.logoutCustomer();
    else auth.logout();
    router.replace('/');
  };

  return (
    <DashboardProvider role={role}>
      <div className={`mf-dashboard ${collapsed ? 'lg:pl-[76px]' : 'lg:pl-[258px]'}`} data-theme={theme}>
        <DashboardNotifications role={role} />
        <a href="#conteudo-painel" className="sr-only z-[70] focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-[#0F141A]">Pular para o conteúdo</a>
        {mobileOpen && <button tabIndex={-1} type="button" aria-label="Fechar navegação" onClick={() => closeDrawer()} className="fixed inset-0 z-40 bg-[#0f141a]/55 lg:hidden" />}
        <aside id="menu-painel" ref={drawer} aria-label={`Navegação do painel ${panelNames[role]}`} className={`mf-sidebar fixed inset-y-0 left-0 z-50 flex w-[258px] max-w-[86vw] flex-col overflow-y-auto border-r border-white/10 bg-[#0F141A] px-3.5 text-[#D4DADF] transition-transform lg:visible lg:translate-x-0 ${collapsed ? 'lg:w-[76px] lg:px-2.5' : ''} ${mobileOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'}`}>
          <div className={`flex min-h-[74px] shrink-0 items-center justify-between gap-2 border-b border-white/10 ${collapsed ? 'lg:justify-center' : 'px-2'}`}>
            <Link href={root} onClick={() => closeDrawer(false)} aria-label="Menu Flow — início do painel">
              <BrandLogo tone="dark" variant="wordmark" className={`w-[166px] ${collapsed ? 'lg:hidden' : ''}`} priority />
              {collapsed && <BrandLogo variant="symbol" className="hidden w-9 rounded-lg lg:inline-block" />}
            </Link>
            <button type="button" data-drawer-close aria-label="Fechar menu" onClick={() => closeDrawer()} className="grid size-10 place-items-center rounded-lg hover:bg-white/10 lg:hidden"><X size={20} aria-hidden /></button>
          </div>
          <nav className="my-3 min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain" aria-label="Menu principal">
            {groups.filter((group) => group.entries.length).map((group) => <div key={group.title}>
              <p className={`px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#99aab4] ${collapsed ? 'lg:sr-only' : ''}`}>{group.title}</p>
              <ul className="space-y-1">{group.entries.map((item) => {
                const active = isCurrent(pathname, item.href, role);
                const Icon = iconFor(item.href, role);
                const count = item.label === 'Pedidos' ? pendingOrders : item.label === 'Faturamento' ? unreadBillingReports : 0;
                return <li key={item.href}><Link href={item.href} onClick={() => closeDrawer(false)} target={item.external ? '_blank' : undefined} rel={item.external ? 'noopener noreferrer' : undefined} aria-current={active ? 'page' : undefined} title={collapsed ? item.label : undefined} className={`relative flex min-h-11 items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-sm font-medium focus-visible:outline-accent ${active ? 'bg-accent font-bold text-[#0F141A]' : 'text-[#d4dadf] hover:bg-white/10 hover:text-white'} ${collapsed ? 'lg:justify-center' : ''}`}>
                  <Icon size={18} strokeWidth={active ? 2.2 : 1.8} className="shrink-0" aria-hidden />
                  <span className={`min-w-0 flex-1 ${collapsed ? 'lg:sr-only' : ''}`}>{item.label}</span>
                  {count > 0 && <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${active ? 'bg-black/10' : 'bg-accent text-[#0F141A]'} ${collapsed ? 'lg:absolute lg:right-0.5 lg:top-0.5 lg:text-[9px]' : ''}`} aria-label={`${count} pendentes`}>{count}</span>}
                </Link></li>;
              })}</ul>
            </div>)}
          </nav>
          <div className="shrink-0 border-t border-white/10 pb-[max(10px,env(safe-area-inset-bottom))] pt-2">
            <button type="button" title={collapsed ? 'Sair' : undefined} onClick={logout} className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-semibold hover:bg-white/10 hover:text-white ${collapsed ? 'lg:justify-center' : ''}`}><LogOut size={18} aria-hidden /><span className={collapsed ? 'lg:sr-only' : undefined}>Sair da conta</span></button>
          </div>
        </aside>
        <header className="mf-shell-header sticky top-0 z-30 border-b border-border bg-surface">
          <div className="mx-auto flex min-h-[68px] max-w-[1700px] items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 xl:px-8">
            <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <button type="button" ref={mobileToggle} aria-label="Abrir menu" aria-expanded={mobileOpen} aria-controls="menu-painel" onClick={() => setMobileOpen(true)} className="grid size-11 shrink-0 place-items-center rounded-lg border border-border text-text-primary hover:bg-background lg:hidden"><Menu size={19} aria-hidden /></button>
              <button type="button" onClick={switchSidebar} aria-controls="menu-painel" aria-expanded={!collapsed} title={collapsed ? 'Expandir menu' : 'Recolher menu'} aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'} className="hidden size-9 shrink-0 place-items-center rounded-lg text-text-secondary hover:bg-background lg:grid">{collapsed ? <PanelLeftOpen size={18} aria-hidden /> : <PanelLeftClose size={18} aria-hidden />}</button>
              <div className="min-w-0">
                <nav aria-label="Localização no painel" className="flex min-w-0 items-center gap-1.5 text-xs text-text-secondary sm:text-sm"><Link href={root} className="hidden shrink-0 hover:underline sm:inline">{panelNames[role]}</Link><ChevronRight size={14} className="hidden shrink-0 sm:block" aria-hidden /><span aria-current="page" className="truncate font-semibold text-text-primary">{current?.label ?? panelNames[role]}</span></nav>
                {establishment?.name && <p className="mt-0.5 truncate text-xs text-text-secondary">{establishment.name}</p>}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              {typeof acceptingOrders === 'boolean' && <span className={`mr-1 hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold md:inline-flex ${acceptingOrders ? 'bg-success/10 text-success' : 'bg-gold/20 text-warning'}`}><span className="size-1.5 rounded-full bg-current" aria-hidden />{receptionLabel}</span>}
              {notifications && <Link href={notifications} aria-label="Notificações" title="Notificações" className="grid size-11 place-items-center rounded-lg text-text-secondary hover:bg-background"><Bell size={19} aria-hidden /></Link>}
              <button type="button" onClick={switchTheme} aria-label={theme === 'light' ? 'Ativar tema escuro' : 'Ativar tema claro'} title={theme === 'light' ? 'Ativar tema escuro' : 'Ativar tema claro'} className="grid size-11 place-items-center rounded-lg text-text-secondary hover:bg-background">{theme === 'light' ? <Moon size={19} aria-hidden /> : <Sun size={19} aria-hidden />}</button>
              {user && <div ref={profile} className="relative">
                <button ref={accountToggle} type="button" onClick={() => setProfileOpen((open) => !open)} aria-expanded={profileOpen} aria-label={`Conta de ${user.name}`} className="flex min-h-11 items-center gap-2 rounded-xl px-1.5 hover:bg-background sm:px-2">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[var(--mf-mint)] text-sm font-extrabold text-[var(--mf-emphasis)]">{initial}</span>
                  <span className="hidden max-w-[135px] truncate text-sm font-semibold text-text-primary md:block">{user.name}</span>
                  <ChevronDown size={13} className="hidden text-text-secondary sm:block" aria-hidden />
                </button>
                {profileOpen && <div className="mf-popover mf-panel absolute right-0 top-full z-10 mt-2 w-[min(260px,calc(100vw-1.2rem))] p-2">
                  <div className="min-w-0 border-b border-border px-2.5 py-2.5"><p className="truncate text-sm font-bold">{user.name}</p><p className="truncate text-xs text-text-secondary">{roleLabel[role]}</p></div>
                  <Link href={`${root}/conta`} onClick={() => setProfileOpen(false)} className="mt-1 flex items-center gap-2 rounded-lg px-2.5 py-2.5 text-sm hover:bg-background"><UserRound size={16} aria-hidden /> Minha conta</Link>
                  <Link href={outlet} onClick={() => setProfileOpen(false)} className="flex items-center gap-2 rounded-lg px-2.5 py-2.5 text-sm hover:bg-background"><ArrowUpRight size={16} aria-hidden /> {establishment?.slug ? 'Abrir loja' : role === 'CUSTOMER' ? 'Explorar lojas' : 'Portal público'}</Link>
                  <button type="button" onClick={logout} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2.5 text-left text-sm text-danger hover:bg-danger/10"><LogOut size={16} aria-hidden /> Sair da conta</button>
                </div>}
              </div>}
            </div>
          </div>
          {typeof acceptingOrders === 'boolean' && <div className="px-3 pb-2 md:hidden"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${acceptingOrders ? 'bg-success/10 text-success' : 'bg-gold/20 text-warning'}`}><span className="size-1.5 rounded-full bg-current" aria-hidden />{receptionLabel}</span></div>}
        </header>
        <main ref={content} id="conteudo-painel" tabIndex={-1} className="mf-shell-content mx-auto w-full min-w-0 max-w-[1700px] px-3 pb-10 pt-5 outline-none sm:px-6 sm:pt-7 xl:px-8">
          {children}
        </main>
      </div>
    </DashboardProvider>
  );
}
