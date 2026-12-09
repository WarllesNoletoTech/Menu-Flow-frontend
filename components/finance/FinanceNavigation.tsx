import Link from 'next/link';
import { BadgePercent, ChartNoAxesCombined, Receipt, SlidersHorizontal, WalletCards } from 'lucide-react';

const adminLinks = [
  { href: '/admin/cobrancas/mensalidades', label: 'Mensalidades', icon: Receipt },
  { href: '/admin/cobrancas/planos', label: 'Faixas por faturamento', icon: SlidersHorizontal },
  { href: '/admin/taxa-de-desenvolvimento', label: 'Taxa de desenvolvimento', icon: BadgePercent },
];

const merchantLinks = [
  { href: '/empresa/faturamento', label: 'Faturamento e relatórios', icon: ChartNoAxesCombined },
  { href: '/empresa/assinatura?aba=mensalidade', label: 'Mensalidade', icon: WalletCards },
  { href: '/empresa/assinatura?aba=taxa-desenvolvimento', label: 'Taxa de desenvolvimento', icon: BadgePercent },
];

export function FinanceNavigation({ scope, current }: { scope: 'admin' | 'merchant'; current: string }) {
  const links = scope === 'admin' ? adminLinks : merchantLinks;
  return (
    <nav aria-label="Navegação financeira" className="report-no-print flex flex-wrap gap-2 border-b border-border pb-3">
      {links.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={href === current ? 'page' : undefined}
          className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors ${href === current ? 'bg-accent text-[#0f141a]' : 'text-text-secondary hover:bg-surface hover:text-text-primary'}`}
        >
          <Icon size={17} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
