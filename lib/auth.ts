'use client';

export type Role = 'SUPER_ADMIN' | 'RESTAURANT_ADMIN' | 'EMPLOYEE' | 'CUSTOMER';
export type User = { home?:string; id: string; name: string; email?: string; phone?: string; reportWhatsapp?: string; role: Role; restaurantId?: string; employeePosition?: 'WAITER'|'KITCHEN'|'BAR'|'CASHIER'|'MANAGER'|'COURIER'|'STOCK'|'ATTENDANT'|'OTHER'; permissions?: string[] };
export type AuthSession = { accessToken: string; user: User };
export type AuthScope = 'STAFF' | 'CUSTOMER';

const LEGACY_SESSION_KEY = 'menu-flow.auth-session';
export const STAFF_SESSION_KEY = 'menu-flow.auth-session.staff.v1';
const CUSTOMER_SESSION_KEY = 'menu-flow.auth-session.customer.v1';

export const dashboardForRole: Record<Role, string> = {
  SUPER_ADMIN: '/admin',
  RESTAURANT_ADMIN: '/empresa/pedidos',
  EMPLOYEE: '/funcionario',
  CUSTOMER: '/cliente',
};

export const roleLabel: Record<Role, string> = {
  SUPER_ADMIN: 'Administrador',
  RESTAURANT_ADMIN: 'Lojista',
  EMPLOYEE: 'Funcionário',
  CUSTOMER: 'Cliente',
};

/** Interpret the authenticated identity returned by the API, never the login page or a role selected by the browser. */
export function authenticatedSession(data: unknown): AuthSession | null {
  if (!data || typeof data !== 'object') return null;
  const value = data as Partial<AuthSession>;
  if (typeof value.accessToken !== 'string' || !value.accessToken.trim() ||
      !value.user || typeof value.user.id !== 'string' || !value.user.id ||
      typeof value.user.name !== 'string' ||
      !Object.prototype.hasOwnProperty.call(dashboardForRole, value.user.role)) return null;
  return { accessToken: value.accessToken, user: value.user };
}

function parseSession(value: string | null): AuthSession | null {
  if (!value) return null;
  try {
    const session = JSON.parse(value) as AuthSession;
    if (!session.accessToken || !session.user?.role || !Object.prototype.hasOwnProperty.call(dashboardForRole, session.user.role)) return null;
    return session;
  } catch {
    return null;
  }
}

function storageGet(key: string) {
  try { return localStorage.getItem(key) || sessionStorage.getItem(key); } catch { return null; }
}

function storageSet(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* Storage pode estar bloqueado pelo navegador. */ }
  try { sessionStorage.setItem(key, value); } catch { /* Mantém compatibilidade quando disponível. */ }
}

function storageRemove(key: string) {
  try { localStorage.removeItem(key); } catch { /* noop */ }
  try { sessionStorage.removeItem(key); } catch { /* noop */ }
}

/**
 * Migra silenciosamente a sessão única usada até a v37 para os dois espaços
 * independentes. Isso preserva quem já estava logado após a atualização.
 */
function migrateLegacySession() {
  const raw = storageGet(LEGACY_SESSION_KEY);
  if (!raw) return;
  const session = parseSession(raw);
  if (session) {
    const target = session.user.role === 'CUSTOMER' ? CUSTOMER_SESSION_KEY : STAFF_SESSION_KEY;
    if (!storageGet(target)) storageSet(target, raw);
  }
  storageRemove(LEGACY_SESSION_KEY);
}

function readScope(scope: AuthScope): AuthSession | null {
  migrateLegacySession();
  const key = scope === 'CUSTOMER' ? CUSTOMER_SESSION_KEY : STAFF_SESSION_KEY;
  const session = parseSession(storageGet(key));
  if (!session) return null;
  if (scope === 'CUSTOMER' && session.user.role !== 'CUSTOMER') return null;
  if (scope === 'STAFF' && session.user.role === 'CUSTOMER') return null;
  return session;
}

function saveScope(session: AuthSession, scope: AuthScope) {
  const key = scope === 'CUSTOMER' ? CUSTOMER_SESSION_KEY : STAFF_SESSION_KEY;
  storageSet(key, JSON.stringify(session));
}

/** Sessão operacional: administrador, lojista ou funcionário. */
export function getSession(): AuthSession | null {
  return readScope('STAFF');
}

/** Sessão exclusiva do cliente do cardápio. */
export function getCustomerSession(): AuthSession | null {
  return readScope('CUSTOMER');
}

/**
 * Mantém compatibilidade com chamadas antigas. A função escolhe o espaço pelo
 * papel do usuário, portanto um login de cliente nunca sobrescreve o lojista.
 */
export function saveSession(session: AuthSession) {
  if (session.user.role === 'CUSTOMER') saveCustomerSession(session);
  else saveScope(session, 'STAFF');
}

export function saveCustomerSession(session: AuthSession) {
  if (session.user.role !== 'CUSTOMER') throw new Error('A sessão informada não pertence a um cliente.');
  saveScope(session, 'CUSTOMER');
}

/** Limpa somente a sessão operacional. */
export function clearSession() {
  storageRemove(STAFF_SESSION_KEY);
}

/** Limpa somente a sessão do cliente, sem afetar lojista/admin/funcionário. */
export function clearCustomerSession() {
  storageRemove(CUSTOMER_SESSION_KEY);
}

export function clearAllSessions() {
  clearSession();
  clearCustomerSession();
  storageRemove(LEGACY_SESSION_KEY);
}

export function safeReturnTo(value: string | null) {
  if (!value || !value.startsWith('/') || value.startsWith('//') ||
    value.includes('\\') || /[\x00-\x1f\x7f]/.test(value)) return '/';
  try {
    // Browsers remove certain controls and resolve dot segments before navigating.
    // Validate the resolved URL as well, without changing a valid local query/hash.
    const origin = 'https://menu-flow.invalid';
    const destination = new URL(value, origin);
    if (destination.origin !== origin || destination.username || destination.password ||
      destination.pathname.startsWith('//')) return '/';
    return value;
  } catch {
    return '/';
  }
}

export const CUSTOMER_STORE_HOME = '/#explorar';

/** Keep intentional customer deep links, never open an operational panel or another login. */
export function customerReturnTo(value: string | null) {
  const destination = safeReturnTo(value);
  try {
    const url = new URL(destination, 'https://menu-flow.invalid');
    const rawPath = decodeURIComponent(destination.split(/[?#]/, 1)[0]);
    if (rawPath.split('/').some(part => part === '.' || part === '..')) return CUSTOMER_STORE_HOME;
    const pathname = decodeURIComponent(url.pathname).replace(/\/+$/, '') || '/';
    if (pathname === '/' || pathname.includes('\\') || pathname.includes('%') ||
      /[\x00-\x1f\x7f]/.test(pathname) || pathname.includes('//') ||
      pathname.split('/').some(part => part === '.' || part === '..')) return CUSTOMER_STORE_HOME;
    if (['/cliente','/cliente/pedidos','/cliente/enderecos','/cliente/conta'].includes(pathname))
      return `${url.pathname}${url.search}${url.hash}`;
    const parts = pathname.slice(1).split('/');
    if (/^(admin|empresa|funcionario|entregador|login|cliente|api|_next)$/i.test(parts[0]) ||
      parts.some(part => /^login$/i.test(part))) return CUSTOMER_STORE_HOME;
    const slug = /^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u;
    const publicLink = (parts.length === 1 && slug.test(parts[0])) ||
      (parts.length === 3 && slug.test(parts[0]) && parts[1] === 'mesa' && !!parts[2]) ||
      (parts.length === 2 && parts[0] === 'acompanhar' && !!parts[1]);
    return publicLink ? `${url.pathname}${url.search}${url.hash}` : CUSTOMER_STORE_HOME;
  } catch { return CUSTOMER_STORE_HOME; }
}

/** Only allow an intentional return path belonging to the authenticated role. */
export function loginDestination(role: Role, requested: string | null) {
  if (role === 'CUSTOMER') return customerReturnTo(requested);
  const fallback = dashboardForRole[role];
  const path = safeReturnTo(requested);
  const base = fallback.split('/').slice(0, 2).join('/');
  const pathname = path.split(/[?#]/, 1)[0];
  if (pathname === '/cliente/login' || pathname.includes('%') || pathname.split('/').some(part => part === '.' || part === '..') || /[\x00-\x1f\x7f]/.test(path)) return fallback;
  return pathname === base || pathname.startsWith(base + '/') ? path : fallback;
}

const staffRoutes:Record<string,string> = {
  '/funcionario/mesas':'TABLES_VIEW', '/funcionario/pedidos':'ORDERS_VIEW', '/funcionario/estoque':'STOCK_VIEW'
};
export function canVisit(user:User,path:string){
  if(user.role!=='EMPLOYEE')return true;
  if(user.employeePosition==='COURIER')return path==='/entregador';
  if(['/funcionario','/funcionario/conta','/funcionario/instalar-app'].includes(path))return true;
  return !!staffRoutes[path] && !!user.permissions?.includes(staffRoutes[path]);
}
export function landing(user:User,requested:string|null=null){
  if(user.role!=='EMPLOYEE')return loginDestination(user.role,requested);
  if(user.employeePosition==='COURIER')return '/entregador';
  const path=loginDestination('EMPLOYEE',requested);
  if(path!=='/funcionario'&&canVisit(user,path.split(/[?#]/)[0]))return path;
  return user.home&&canVisit(user,user.home)?user.home:'/funcionario';
}
