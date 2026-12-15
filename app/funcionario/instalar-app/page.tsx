'use client';

import { Download, Smartphone } from 'lucide-react';
import { BrandLogo } from '../../../components/BrandLogo';
import { PageHeader, Panel, StatusBadge } from '../../../components/ui/dashboard';
import { useState } from 'react';
import { usePwaInstall } from '../../../components/pwa/PwaInstallContext';

export default function InstallWaiterAppPage() {
  const { canInstall, installed, standalone, runtimeMode, install } = usePwaInstall();
  const [message, setMessage] = useState('');

  async function startInstall() {
    setMessage('');
    const result = await install();
    if (result === 'accepted') setMessage('Instalação iniciada. O Menu Flow Funcionários ficará disponível como aplicativo.');
    if (result === 'dismissed') setMessage('A instalação foi cancelada. Você pode tentar novamente.');
    if (result === 'unavailable') setMessage('Use a opção de instalar aplicativo ou adicionar à tela inicial do navegador.');
  }

  return <section className="mx-auto max-w-5xl space-y-5">
    <PageHeader title="Menu Flow Funcionários" description="Instale o aplicativo para abrir sua área de trabalho no celular." />
    <div className="grid gap-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]">
      <Panel>
        <div className="mb-5 flex items-center gap-3"><BrandLogo variant="symbol" className="w-12 rounded-xl" /><div><h2 className="font-extrabold">Aplicativo da equipe</h2><p className="text-sm text-text-secondary">Menu Flow</p></div></div>
        {installed ? <StatusBadge tone="success">Instalado neste dispositivo</StatusBadge>
          : standalone && runtimeMode !== 'garcom' ? <StatusBadge tone="warning">Abra no navegador para instalar o app da equipe</StatusBadge>
          : !canInstall ? <p>Use as instruções de instalação manual.</p> : <button type="button" onClick={() => void startInstall()} className="mf-button mf-button--primary"><Download size={17} aria-hidden /> Instalar Menu Flow Funcionários</button>}
        {message && <p role="status" className="mt-4 text-sm text-text-secondary">{message}</p>}
      </Panel>
      <Panel title="Instalação manual">
        <p className="flex items-start gap-2 text-sm leading-relaxed text-text-secondary"><Smartphone size={19} className="mt-0.5 shrink-0" aria-hidden /> No iPhone ou iPad, abra no Safari e toque em Compartilhar e Adicionar à Tela de Início. No Chrome do celular ou computador, abra o menu e escolha Instalar app ou Adicionar à tela inicial.</p>
        <p className="mt-3 text-sm leading-relaxed text-text-secondary">O aplicativo usa a sessão do funcionário e as permissões da loja.</p>
      </Panel>
    </div>
  </section>;
}
