'use client';

import { useState } from 'react';
import { OwnerManagement } from '../../../components/ifood/Management';
import { IfoodLogisticsStatus } from '../../../components/empresa/IfoodLogisticsStatus';
import { IfoodLogisticsTrial } from '../../../components/couriers/IfoodLogisticsTrial';
import { Logistics } from '../../../components/couriers/Logistics';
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
        <section aria-labelledby="ifood-integration" className="space-y-4">
          <h2 id="ifood-integration" className="font-heading text-lg font-extrabold">
            iFood
          </h2>
          <OwnerManagement restaurantId={establishment._id} key={establishment._id} request={request} />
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
      <Logistics />
      <Panel title="WhatsApp" description="Acesse as configurações e o atendimento do WhatsApp da sua loja.">
        <Link href="/empresa/whatsapp" className="mf-button">
          Acessar WhatsApp
        </Link>
      </Panel>
    </section>
  );
}
