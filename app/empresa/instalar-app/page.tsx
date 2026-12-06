'use client';

import { Download, Monitor, Smartphone, Store, Tablet } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { usePwaInstall } from '../../../components/pwa/PwaInstallContext';
import { PageHeader, Panel, StatusBadge } from '../../../components/ui/dashboard';

export default function InstallMerchantAppPage() {
  const { canInstall, installed, standalone, runtimeMode, install } = usePwaInstall();
  const [message, setMessage] = useState('');

  const startInstall = async () => {
    setMessage('');
    const result = await install();
    if (result === 'accepted') setMessage('Instalação iniciada. O Menu Flow Lojista ficará disponível como aplicativo.');
    if (result === 'dismissed') setMessage('A instalação foi cancelada. Você pode tentar novamente quando quiser.');
    if (result === 'unavailable') setMessage('O navegador não liberou o botão automático. Use a opção de instalar do próprio navegador.');
  };

  return (
    <section className="space-y-5">
      <PageHeader title="Instalar aplicativo" description="Adicione o Menu Flow Lojista à tela inicial do celular ou do computador." />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,.85fr)]">
        <section className="mf-panel grid min-w-0 gap-5 p-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-center sm:p-6">
          <img src="/assets/branding/menu-flow-icon-192.png" alt="" width={96} height={96} className="h-20 w-20 rounded-2xl sm:h-24 sm:w-24" />
          <div className="min-w-0">
            <h2 className="text-xl font-extrabold">Menu Flow Lojista</h2>
            <p className="mt-1 text-sm text-text-secondary">O ícone instalado abre diretamente no painel da sua loja.</p>
            <div className="mt-4">
              {installed ? <StatusBadge tone="success">Aplicativo instalado neste dispositivo</StatusBadge>
                : standalone && runtimeMode !== 'lojista' ? <StatusBadge tone="warning">Abra no navegador para instalar</StatusBadge>
                  : canInstall ? <button type="button" onClick={() => void startInstall()} className="mf-button mf-button--primary"><Download size={18} aria-hidden /> Instalar Menu Flow Lojista</button>
                    : <button type="button" onClick={() => window.location.reload()} className="mf-button">Preparar instalação</button>}
            </div>
            {message && <p role="status" className="mt-3 text-sm text-text-secondary">{message}</p>}
          </div>
        </section>
        <Panel title="Acesso à operação">
          <ul className="space-y-3 text-sm text-text-secondary">
            <li className="flex items-start gap-2"><Smartphone size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden /><span>Procure pelo ícone <strong>MF Lojista</strong> após a instalação.</span></li>
            <li className="flex items-start gap-2"><Store size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden /><span>Abra pedidos, cardápio e configurações pelo painel do estabelecimento.</span></li>
          </ul>
        </Panel>
      </div>

      {!installed && !canInstall && !standalone && (
        <Panel title="Instalação pelo navegador" description="Use o menu do dispositivo caso o botão de instalação esteja indisponível.">
          <div className="grid gap-3 md:grid-cols-3">
            <InstallStep title="Android / Chrome" icon={<Smartphone size={19} />}>Abra o menu e escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</InstallStep>
            <InstallStep title="Windows / PC" icon={<Monitor size={19} />}>No Chrome ou Edge, use o ícone de instalação na barra de endereço ou a opção <b>Instalar Menu Flow Lojista</b> no menu.</InstallStep>
            <InstallStep title="iPhone / iPad" icon={<Tablet size={19} />}>No Safari, toque em <b>Compartilhar</b> e depois em <b>Adicionar à Tela de Início</b>.</InstallStep>
          </div>
        </Panel>
      )}
    </section>
  );
}

function InstallStep({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return <article className="rounded-xl border border-border p-4"><span className="mf-icon-box" aria-hidden>{icon}</span><h3 className="mt-3 font-bold">{title}</h3><p className="mt-1 text-sm leading-relaxed text-text-secondary">{children}</p></article>;
}
