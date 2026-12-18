import type { Role, User } from './auth';
import { canVisit } from './auth';
import { dashboardMenus, type DashboardItem } from './dashboard-config';

export type NavigationGroup = { id: string; title: string; entries: DashboardItem[]; direct?: boolean };
type GroupSpec = { id: string; title: string; routes: string[]; direct?: boolean };
const spec = (id: string, title: string, routes: string[], direct = false): GroupSpec => ({ id, title, routes, direct });
export const PANEL_ROOT: Record<Role, string> = {
  SUPER_ADMIN: '/admin', RESTAURANT_ADMIN: '/empresa', EMPLOYEE: '/funcionario', CUSTOMER: '/cliente',
};
const groups: Record<Role, GroupSpec[]> = {
  RESTAURANT_ADMIN: [
    spec('home', 'Visão geral', ['/empresa'], true),
    spec('operations', 'Operação', ['/empresa/pedidos', '/empresa/mesas']),
    spec('catalog', 'Cardápios', ['/empresa/cardapio', '/empresa/cardapio?tab=ifood']),
    spec('delivery', 'Entregas', ['/empresa/entregadores', '/empresa/entregadores?aba=equipe', '/empresa/entregadores?aba=financeiro']),
    spec('service', 'Atendimento', ['/empresa/whatsapp', '/empresa/suporte']),
    spec('marketing', 'Marketing', ['/empresa/marketing', '/empresa/notificacoes']),
    spec('management', 'Gestão', ['/empresa/funcionarios', '/empresa/clientes', '/empresa/estoque', '/empresa/alertas']),
    spec('billing', 'Financeiro', ['/empresa/assinatura', '/empresa/assinatura?aba=taxa-desenvolvimento', '/empresa/despesas']),
    spec('reports', 'Relatórios', ['/empresa/faturamento', '/empresa/cardapio?tab=performance']),
    spec('integrations', 'Integrações', ['/empresa/integracoes'], true),
    spec('settings', 'Configurações', ['/empresa/dados', '/empresa/horarios', '/empresa/configuracoes', '/empresa/instalar-app', '/empresa/conta']),
  ],
  SUPER_ADMIN: [
    spec('home', 'Visão geral', ['/admin'], true),
    spec('management', 'Plataforma', ['/admin/restaurantes', '/admin/usuarios', '/admin/tipos-estabelecimento']),
    spec('operations', 'Operação', ['/admin/pedidos', '/admin/entregadores']),
    spec('billing', 'Financeiro', ['/admin/cobrancas', '/admin/taxa-de-desenvolvimento']),
    spec('service', 'Atendimento', ['/admin/suporte', '/admin/whatsapp']),
    spec('marketing', 'Comunicação', ['/admin/banners', '/admin/notificacoes']),
    spec('integrations', 'Integrações', ['/admin/integracoes'], true),
    spec('account', 'Conta', ['/admin/conta', '/']),
  ],
  EMPLOYEE: [
    spec('home', 'Visão geral', ['/funcionario'], true),
    spec('operations', 'Operação', ['/funcionario/mesas', '/funcionario/pedidos', '/funcionario/estoque']),
    spec('account', 'Conta', ['/funcionario/instalar-app', '/funcionario/conta']),
  ],
  CUSTOMER: [
    spec('home', 'Visão geral', ['/cliente'], true),
    spec('orders', 'Meus pedidos', ['/cliente/pedidos'], true),
    spec('account', 'Minha conta', ['/cliente/enderecos', '/cliente/conta']),
    spec('explore', 'Explorar lojas', ['/'], true),
  ],
};

const labels: Record<string, string> = {
  '/empresa/mesas': 'Mesas e caixa', '/empresa/cardapio': 'Menu Flow',
  '/empresa/cardapio?tab=ifood': 'iFood',
  '/empresa/cardapio?tab=performance': 'Desempenho do cardápio',
  '/empresa/entregadores': 'Acompanhar entregas',
  '/empresa/entregadores?aba=equipe': 'Entregadores próprios',
  '/empresa/entregadores?aba=financeiro': 'Repasses e pagamentos',
  '/empresa/assinatura': 'Mensalidade',
  '/empresa/assinatura?aba=taxa-desenvolvimento': 'Taxa de desenvolvimento',
  '/empresa/faturamento': 'Vendas e faturamento',
  '/admin/cobrancas': 'Cobranças e planos',
};
const aliases: Record<string, string> = {
  '/empresa/pedidos': 'pdv aceitar pausar reativar loja cozinha ifood',
  '/empresa/mesas': 'comanda cozinha garçom caixa',
  '/empresa/cardapio': 'categoria produtos complementos montagem prévia',
  '/empresa/entregadores': 'motoboy logística rappidex acompanhar status',
  '/empresa/whatsapp': 'inteligência artificial ia conversas robô',
  '/empresa/integracoes': 'ifood pdv merchant catalog logistics rappidex whatsapp',
  '/admin/integracoes': 'ifood pdv merchant catalog logistics rappidex widget',
  '/empresa/assinatura': 'pix cobrança pagamento assinatura vencida',
  '/empresa/marketing': 'banner promoção fidelidade',
};

export function buildNavigation(role: Role, user?: User | null, extra: DashboardItem[] = []): NavigationGroup[] {
  const result = groups[role].map(group => ({
    id: group.id, title: group.title, direct: group.direct,
    entries: group.routes.flatMap(href => {
      const path = href.split('?')[0];
      if (role === 'EMPLOYEE' && (!user || !canVisit(user, path))) return [];
      const item = dashboardMenus[role].find(entry => entry.href === path);
      return item ? [{ ...item, href, label: labels[href] ?? item.label }] : [];
    }),
  })).filter(group => group.entries.length);
  if (extra.length) result.push({ id: 'shortcuts', title: 'Acesso rápido', direct: false, entries: extra.filter(item => role !== 'EMPLOYEE' || !!user && canVisit(user, item.href.split('?')[0])) });
  return result.filter(group => group.entries.length);
}

export function activeNavigation(groups: NavigationGroup[], pathname: string, query: string) {
  const params = new URLSearchParams(query);
  const candidates = groups.flatMap(group => group.entries.map(item => ({ group, item })))
    .filter(({ item }) => {
      const [path, search] = item.href.split('?');
      if (item.external || path === '/') return false;
      const root = Object.values(PANEL_ROOT).includes(path);
      if (pathname !== path && (root || !pathname.startsWith(path + '/'))) return false;
      return !search || [...new URLSearchParams(search)].every(([key, value]) => params.get(key) === value);
    });
  return candidates.sort((a,b) => b.item.href.length - a.item.href.length)[0];
}

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function searchNavigation(groups: NavigationGroup[], term: string) {
  const tokens = normalize(term.trim()).split(/\s+/).filter(Boolean);
  return groups.flatMap(group => group.entries.filter(item => {
    const text = normalize(group.title + ' ' + item.label + ' ' + (aliases[item.href] ?? ''));
    return tokens.every(token => text.includes(token));
  }).map(item => ({ group, item })));
}
