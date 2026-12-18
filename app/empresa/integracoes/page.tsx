'use client';

import { useState } from 'react';
import { OwnerManagement } from '../../../components/ifood/Management';
import { IfoodLogisticsStatus } from '../../../components/empresa/IfoodLogisticsStatus';
import { IfoodLogisticsTrial } from '../../../components/couriers/IfoodLogisticsTrial';
import { Store, BookOpen, Truck, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useEmpresa } from '../../../components/empresa/EmpresaContext';
import { IfoodConnectivityPanel } from '../../../components/empresa/IfoodConnectivityPanel';
import { IfoodSettings } from '../../../components/empresa/IfoodWidgetOverlay';
import { ErrorState, LoadingState, PageHeader, Panel } from '../../../components/ui/dashboard';

export default function MerchantIntegrationsPage() {
  const [diagnostics, show] = useState(false);
  const { establishment, request, loadingCompany, companyError, refreshCompany } = useEmpresa();
  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Integrações"
        description="Gerencie as conexões e acompanhe a situação das plataformas integradas ao seu estabelecimento."
      />
      {companyError && (
        <ErrorState description={companyError} retry={() => void refreshCompany().catch(() => undefined)} />
      )}
      {loadingCompany && !establishment && <LoadingState label="Carregando estabelecimento" />}
      {establishment && !companyError && (
        <section aria-label="iFood" className="space-y-4">
          <Panel title="iFood" description="Gerencie sua loja e os pedidos sem sair do Menu Flow.">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { href: '/empresa/pedidos', title: 'Pedidos e funcionamento', text: 'Receba pedidos, pause ou reative a loja.', Icon: Store },
                { href: '/empresa/cardapio?tab=ifood', title: 'Cardápio iFood', text: 'Edite produtos, preços e disponibilidade.', Icon: BookOpen },
                { href: '/empresa/entregadores', title: 'Entregas', text: 'Acompanhe as entregas e sua equipe.', Icon: Truck },
              ].map(({href,title,text,Icon}) => <Link key={href} href={href} className="flex items-start gap-3 rounded-xl border border-border p-4 hover:bg-background"><Icon size={22} className="shrink-0 text-success"/><span><strong className="block">{title}</strong><span className="text-sm text-text-secondary">{text}</span></span></Link>)}
            </div>
          </Panel>
          <OwnerManagement showShortcuts={false} restaurantId={establishment._id} key={establishment._id} request={request} />
          <details className="mf-card space-y-4 p-4" onToggle={(e) => show(e.currentTarget.open)}>
            <summary className="cursor-pointer font-semibold">
              Verificar conexão e testar entregas do iFood
            </summary>
            {diagnostics && (
              <>
                <IfoodConnectivityPanel
                  key={establishment._id}
                  request={request}
                  restaurantId={establishment._id}
                  path="/restaurants/me/ifood-connectivity"
                />
                <IfoodLogisticsStatus />
                <IfoodLogisticsTrial key={'logistics-' + establishment._id} request={request} />
              </>
            )}
          </details>
          <details className="mf-card space-y-4 p-4">
            <summary className="cursor-pointer font-semibold">
              Configurar o painel flutuante do iFood (Widget)
            </summary>
            <IfoodSettings />
          </details>
        </section>
      )}
      <Panel title="Entregas e Rappidex" description="Configure o responsável pelas entregas na central de entregadores.">
        <Link href="/empresa/entregadores?aba=configuracoes" className="mf-button"><Truck size={17}/> Configurar entregas</Link>
      </Panel>
      <Panel title="WhatsApp" description="Acesse as configurações e o atendimento do WhatsApp da sua loja.">
        <Link href="/empresa/whatsapp" className="mf-button">
          <MessageCircle size={17}/> Acessar WhatsApp
        </Link>
      </Panel>
    </section>
  );
}
