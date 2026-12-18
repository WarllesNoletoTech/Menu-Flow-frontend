'use client';

import Link from 'next/link';
import {
  ArrowUpRight, Bell, BookOpen, CalendarClock, ChartNoAxesCombined, ChevronDown, ChevronRight,
  CreditCard, Image, LayoutDashboard, LogOut, MapPin, Menu, MessageCircle, Moon, PanelLeftClose, Search, Plug,
  PanelLeftOpen, ReceiptText, Settings, Smartphone, Store, Sun, Tags, Truck, UserRound, Users,
  UtensilsCrossed, X,
} from 'lucide-react';
import { type ReactNode, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { roleLabel, type Role } from '../../lib/auth';
import { useAuth } from '../AuthProvider';
import { BrandLogo } from '../BrandLogo';
import { DashboardNotifications } from '../notifications/DashboardNotifications';
import { DashboardProvider } from './DashboardContext';
import { panelNames, type DashboardItem } from './config';
import { activeNavigation, buildNavigation, PANEL_ROOT, searchNavigation } from '../../lib/dashboard-navigation';
import { Dialog } from '../ui/dashboard';
import { PwaInstallPrompt } from '../pwa/PwaInstallPrompt';
import { acquireScrollLock } from '../../lib/modal-lifecycle';
import { useEntranceMotion } from '../ui/useEntranceMotion';

type Establishment = { name: string; slug?: string; open?: boolean; canAcceptOrdersNow?:boolean; acceptingOrders?: boolean; openingStatus?: { status: string } };
type Theme = 'light' | 'dark';

function iconFor(href: string, role: Role) {
  href = href.split('?')[0];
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
  if (href.endsWith('/entregadores')) return Truck;
  if (href.endsWith('/integracoes')) return Plug;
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

function QueryObserver({ onChange }: { onChange: (query: string) => void }) {
  const params = useSearchParams();
  useEffect(() => onChange(params.toString()), [params, onChange]);
  return null;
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
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<string[]>(['operations']);
  const [searchOpen, setSearchOpen] = useState(false);
  const [term, setTerm] = useState('');
  const [focused, setFocused] = useState(0);
  const [loadedPreference, setLoadedPreference] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const preferenceKey = `menu-flow-navigation-groups:${role}:${user?.id ?? 'anonymous'}`;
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

  const groups = useMemo(() => buildNavigation(role, user, extraItems), [role, user, extraItems]);
  const active = activeNavigation(groups, pathname, query);
  const current = active?.item;
  const activeGroup = active?.group.id;
  const results = searchNavigation(groups, term);
  useEffect(() => {
    let saved = ['operations'];
    try {
      const value = JSON.parse(readPreference(preferenceKey) ?? 'null');
      if (Array.isArray(value)) saved = value.filter(item => typeof item === 'string');
    } catch { /* Ignore invalid local data. */ }
    setExpanded(saved);
    setLoadedPreference(preferenceKey);
  }, [preferenceKey]);
  useEffect(() => {
    if (loadedPreference === preferenceKey && activeGroup) {
      setExpanded(previous => previous.includes(activeGroup) ? previous : [...previous, activeGroup]);
    }
  }, [activeGroup, pathname, query, loadedPreference, preferenceKey]);
  useEffect(() => {
    if (loadedPreference === preferenceKey) savePreference(preferenceKey, JSON.stringify(expanded));
  }, [expanded, loadedPreference, preferenceKey]);
  const openSearch = useCallback(() => {
    setMobileOpen(false); setProfileOpen(false); setTerm(''); setFocused(0); setSearchOpen(true);
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]')) {
        event.preventDefault(); openSearch();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openSearch]);
  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);
  const closeSearch = () => { setSearchOpen(false); requestAnimationFrame(() => searchTrigger.current?.focus()); };
  const toggleGroup = (id: string) => {
    if (collapsed && window.matchMedia('(min-width: 1024px)').matches) {
      setCollapsed(false); savePreference('menu-flow-dashboard-sidebar', 'expanded');
      setExpanded(previous => previous.includes(id) ? previous : [...previous, id]);
    } else setExpanded(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id]);
  };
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
        <Suspense fallback={null}><QueryObserver onChange={setQuery} /></Suspense>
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
          <div className={`mf-nav-context mt-3 shrink-0 ${collapsed ? 'lg:hidden' : ''}`}>
            <span className="mf-nav-avatar"><Store size={18} aria-hidden /></span>
            <div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{establishment?.name || panelNames[role]}</p><p className="truncate text-xs text-[#a5b5bf]">{roleLabel[role]}</p></div>
          </div>
          <nav className="my-3 min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain" aria-label="Menu principal">
            {groups.map(group => {
              const open = expanded.includes(group.id);
              const selected = activeGroup === group.id;
              const GroupIcon = iconFor(group.entries[0].href, role);
              const groupCount = group.entries.some(item => item.href.endsWith('/pedidos')) ? pendingOrders : group.entries.some(item => item.href.endsWith('/faturamento')) ? unreadBillingReports : 0;
              const renderItem = (item: DashboardItem) => {
                const active = current?.href === item.href;
                const Icon = iconFor(item.href, role);
                const count = item.href.endsWith('/pedidos') ? pendingOrders : item.href.endsWith('/faturamento') ? unreadBillingReports : 0;
                return <li key={item.href}><Link href={item.href} onClick={() => closeDrawer(false)} target={item.external ? '_blank' : undefined} rel={item.external ? 'noopener noreferrer' : undefined} aria-current={active ? 'page' : undefined} title={collapsed ? item.label : undefined} className={`mf-nav-link relative flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium ${active ? 'bg-accent font-bold text-[#0F141A]' : 'text-[#d4dadf] hover:bg-white/10 hover:text-white'} ${collapsed ? 'lg:justify-center' : ''}`}>
                  <Icon size={18} strokeWidth={active ? 2.2 : 1.8} className="shrink-0" aria-hidden />
                  <span className={`min-w-0 flex-1 ${collapsed ? 'lg:sr-only' : ''}`}>{item.label}</span>
                  {count > 0 && <span className={`mf-nav-count ${active ? 'bg-black/10' : 'bg-accent text-[#0F141A]'} ${collapsed ? 'lg:absolute lg:right-0.5 lg:top-0.5' : ''}`} aria-label={`${count} pendentes`}>{count}</span>}
                </Link></li>;
              };
              return <div key={group.id} className="min-w-0">
                {group.direct ? <ul>{group.entries.map(renderItem)}</ul> : <>
                  <button type="button" data-nav-group={group.id} aria-expanded={open} aria-controls={`nav-group-${group.id}`} title={collapsed ? group.title : undefined} onClick={() => toggleGroup(group.id)} className={`mf-nav-group flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm font-semibold ${selected ? 'mf-nav-group-active' : ''} ${collapsed ? 'lg:justify-center' : ''}`}>
                    <GroupIcon size={18} strokeWidth={1.8} className="shrink-0" aria-hidden />
                    <span className={`min-w-0 flex-1 ${collapsed ? 'lg:sr-only' : ''}`}>{group.title}</span>
                    {groupCount > 0 && (!open || collapsed) && <span className={`mf-nav-count bg-accent text-[#0F141A] ${collapsed ? 'lg:hidden' : ''}`}>{groupCount}</span>}
                    <ChevronDown size={14} aria-hidden className={`${open ? 'rotate-180' : ''} ${collapsed ? 'lg:hidden' : ''}`} />
                  </button>
                  <ul id={`nav-group-${group.id}`} hidden={!open} className={`mf-nav-sublist space-y-0.5 ${collapsed ? 'lg:hidden' : ''}`}>{group.entries.map(renderItem)}</ul>
                </>}
              </div>;
            })}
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
              <button ref={searchTrigger} type="button" onClick={openSearch} aria-label="Buscar funcionalidades" title="Buscar funcionalidades (Ctrl ou ⌘ + K)" className="mf-search-trigger flex size-10 items-center justify-center gap-2 rounded-xl text-text-secondary hover:bg-background xl:w-auto xl:px-3">
                <Search size={19} aria-hidden /><span className="hidden text-sm xl:inline">Buscar</span><kbd className="hidden text-xs xl:inline">Ctrl K</kbd>
              </button>
              {typeof acceptingOrders === 'boolean' && <span className={`mr-1 hidden items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold md:inline-flex ${acceptingOrders ? 'bg-success/10 text-success' : 'bg-gold/20 text-warning'}`}><span className="size-1.5 rounded-full bg-current" aria-hidden />{receptionLabel}</span>}
              {notifications && <Link href={notifications} aria-label="Notificações" title="Notificações" className="grid size-9 place-items-center rounded-lg text-text-secondary hover:bg-background sm:size-11"><Bell size={19} aria-hidden /></Link>}
              <button type="button" onClick={switchTheme} aria-label={theme === 'light' ? 'Ativar tema escuro' : 'Ativar tema claro'} title={theme === 'light' ? 'Ativar tema escuro' : 'Ativar tema claro'} className="grid size-9 place-items-center rounded-lg text-text-secondary hover:bg-background sm:size-11">{theme === 'light' ? <Moon size={19} aria-hidden /> : <Sun size={19} aria-hidden />}</button>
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
          <PwaInstallPrompt placement="panel" />
          {children}
        </main>
        {searchOpen && <Dialog title="Buscar funcionalidades" onClose={closeSearch}>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" size={19} aria-hidden />
            <input ref={searchRef} type="search" autoComplete="off" aria-label="Pesquisar no painel" placeholder="Ex.: pedidos, cardápio, Pix" className="field !mt-0 !pl-10" value={term} onChange={event => { setTerm(event.target.value); setFocused(0); }} onKeyDown={event => {
              if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeSearch(); }
              else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault(); setFocused(index => {
                  const next = Math.max(0, Math.min(results.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)));
                  requestAnimationFrame(() => document.getElementById(`mf-search-result-${next}`)?.scrollIntoView({block:'nearest'}));
                  return next;
                });
              } else if (event.key === 'Enter' && results[focused]) {
                event.preventDefault(); const item = results[focused].item; closeSearch(); if (item.external) window.open(item.href, '_blank', 'noopener,noreferrer'); else router.push(item.href);
              }
            }} />
          </div>
          <p className="my-3 text-xs font-semibold text-text-secondary" aria-live="polite">{results.length ? `${results.length} funcionalidades` : 'Nenhuma funcionalidade encontrada'}</p>
          <ul className="max-h-[48dvh] space-y-1 overflow-y-auto overscroll-contain">
            {results.map(({ group, item }, index) => {
              const Icon = iconFor(item.href, role);
              return <li key={item.href}><Link id={`mf-search-result-${index}`} href={item.href} target={item.external ? '_blank' : undefined} rel={item.external ? 'noopener noreferrer' : undefined} onClick={closeSearch} onMouseEnter={() => setFocused(index)} className={`flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 ${index === focused ? 'bg-background ring-1 ring-border' : ''}`}><span className="mf-icon-box"><Icon size={18} aria-hidden /></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{item.label}</span><span className="block text-xs text-text-secondary">{group.title}</span></span><ChevronRight size={16} className="text-text-secondary" aria-hidden /></Link></li>;
            })}
          </ul>
        </Dialog>}
      </div>
    </DashboardProvider>
  );
}
