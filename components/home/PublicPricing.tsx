'use client';

import { useEffect, useState } from 'react';
import { CircleDollarSign } from 'lucide-react';
import { apiUrl } from '../../lib/api';
import { formatDevelopmentFee } from '../../lib/development-fee';

type Tier = { minRevenueCents: number; maxRevenueCents: number | null; amountCents: number };

function revenueLabel(tier: Tier) {
  if (tier.maxRevenueCents === null) {
    return tier.minRevenueCents === 0
      ? 'Qualquer faturamento'
      : `A partir de ${formatDevelopmentFee(tier.minRevenueCents)}`;
  }
  return tier.minRevenueCents === 0
    ? `Até ${formatDevelopmentFee(tier.maxRevenueCents)}`
    : `${formatDevelopmentFee(tier.minRevenueCents)} a ${formatDevelopmentFee(tier.maxRevenueCents)}`;
}

export function PublicPricing({ contactHref }: { contactHref?: string }) {
  const [tiers, setTiers] = useState<Tier[]>();
  const [error, setError] = useState(false);

  useEffect(() => {
    let controller: AbortController | undefined;
    function refresh() {
      controller?.abort();
      const current = new AbortController();
      controller = current;
      void fetch(apiUrl('/public/billing-plan'), { cache: 'no-store', signal: current.signal })
        .then(async response => {
          if (!response.ok) throw new Error();
          const plan = await response.json() as { tiers?: Tier[] };
          if (!current.signal.aborted) {
            setTiers(Array.isArray(plan.tiers) ? plan.tiers : []);
            setError(false);
          }
        })
        .catch(() => { if (!current.signal.aborted) { setTiers([]); setError(true); } });
    }
    function refreshVisible() { if (document.visibilityState === 'visible') refresh(); }
    refresh();
    window.addEventListener('focus', refreshVisible);
    document.addEventListener('visibilitychange', refreshVisible);
    const timer = window.setInterval(refreshVisible, 30_000);
    return () => {
      controller?.abort(); window.clearInterval(timer);
      window.removeEventListener('focus', refreshVisible);
      document.removeEventListener('visibilitychange', refreshVisible);
    };
  }, []);

  return (
    <section id="planos" aria-labelledby="pricing-title" className="scroll-mt-6 border-y border-border bg-surface">
      <div className="mx-auto max-w-[1440px] px-5 py-12 sm:px-8 lg:px-[5%] lg:py-16">
        <h2 id="pricing-title" className="text-balance text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">Mensalidade por faturamento.</h2>
        <p className="mt-3 max-w-2xl text-text-secondary">O plano padrão considera o faturamento elegível do estabelecimento no mês anterior.</p>
        {!tiers && <p role="status" className="mt-6 text-sm text-text-secondary">Consultando as faixas vigentes…</p>}
        {error && <p role="status" className="mt-4 text-sm text-text-secondary">Não foi possível consultar os preços vigentes. Tente novamente ou fale com nossa equipe.</p>}
        {tiers && (tiers.length ? (
          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tiers.map((tier) => (
              <article key={tier.minRevenueCents} className="rounded-2xl border border-border bg-background p-5 sm:p-6">
                <CircleDollarSign className="size-6 text-primary" aria-hidden="true" />
                <h3 className="mt-4 text-sm font-semibold text-text-secondary">{revenueLabel(tier)}</h3>
                <p className="mt-2 text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">{formatDevelopmentFee(tier.amountCents)} <span className="text-sm font-normal tracking-normal text-text-secondary">/ mês</span></p>
              </article>
            ))}
          </div>
        ) : <a href={contactHref ?? "#contato"} target={contactHref ? "_blank" : undefined} rel={contactHref ? "noopener noreferrer" : undefined} className="mt-5 inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-bold text-text-primary hover:border-primary/50">Consultar preços</a>)}
      </div>
    </section>
  );
}
