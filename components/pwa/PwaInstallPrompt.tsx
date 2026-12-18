'use client';

import { usePathname } from 'next/navigation';
import { Download, Smartphone, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePwaInstall } from './PwaInstallContext';
import { useAuth } from '../AuthProvider';
import { Dialog } from '../ui/dashboard';

export function PwaInstallPrompt({ placement = 'global' }: { placement?: 'global' | 'panel' }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const { canInstall, installed, standalone, install, mode } = usePwaInstall();
  const [hidden, setHidden] = useState(true);
  const [manual, setManual] = useState(false);
  const [ios, setIos] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const inPanel = ['/admin', '/empresa', '/funcionario', '/cliente'].some(root => pathname === root || pathname.startsWith(root + '/')) && !pathname.endsWith('/login');
  const key = `menu-flow.install-dismissed:${mode}`;
  useEffect(() => {
    setReady(true);
    setIos(/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    try { setHidden(sessionStorage.getItem(key) === '1'); } catch { setHidden(false); }
    setManual(false);
  }, [key]);
  const dismiss = () => {
    setHidden(true);
    try { sessionStorage.setItem(key, '1'); } catch { /* optional browser storage */ }
  };

  if (!ready || (placement === 'global' && inPanel) || (placement === 'panel' && !inPanel) ||
    (!canInstall && !ios && !manual) || installed || standalone || hidden || (mode === 'garcom' && user?.role !== 'EMPLOYEE') ||
    pathname.endsWith('/instalar-app')) return null;

  const name = { admin: 'Admin', garcom: 'Funcionários', cliente: 'Cliente', entregador: 'Entregador', lojista: 'Lojista' }[mode];
  const title = 'Instalar Menu Flow ' + name;
  const startInstall = async () => {
    if (!canInstall) { setManual(true); return; }
    setBusy(true);
    try {
      const choice = await install();
      if (choice === 'unavailable') setManual(true);
      else dismiss();
    } finally { setBusy(false); }
  };
  return (
    <aside role="region" aria-label={title} className={`mf-install-prompt mf-install-card mf-panel ${placement === 'panel' ? 'mb-5' : 'mx-auto my-3'}`}>
      <img src="/assets/branding/menu-flow-icon-192.png" alt="" className="size-11 shrink-0 rounded-xl object-contain" />
      <div className="min-w-0">
        <p className="text-sm font-bold text-text-primary">{title}</p>
        <p className="mt-1 text-xs leading-relaxed text-text-secondary">{mode === 'lojista' ? 'Acesse os pedidos e a gestão da sua loja direto pela tela inicial.' : 'Tenha acesso rápido, sem precisar procurar o site no navegador.'}</p>
      </div>
      <button type="button" disabled={busy} onClick={() => void startInstall()} className="mf-button mf-button--primary mf-install-action"><Download size={16} aria-hidden /> {canInstall ? 'Instalar' : 'Como instalar'}</button>
      <button type="button" aria-label="Fechar aviso de instalação" onClick={dismiss} className="mf-install-dismiss grid size-10 shrink-0 place-items-center rounded-xl text-text-secondary hover:bg-background"><X size={18} aria-hidden /></button>
      {manual && <Dialog title="Instale o Menu Flow" onClose={() => setManual(false)}>
        <div className="space-y-3 text-sm text-text-secondary"><span className="mf-icon-box"><Smartphone size={22} aria-hidden /></span>
          {ios ? <p>No Safari, toque em <strong>Compartilhar</strong>, escolha <strong>Adicionar à Tela de Início</strong> e confirme em Adicionar. Se estiver em outro navegador, abra o Menu Flow no Safari.</p>
            : <p>No menu do navegador, procure <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>, se a opção estiver disponível.</p>}
          <button type="button" className="mf-button mf-button--primary" onClick={() => { setManual(false); dismiss(); }}>Entendi</button>
        </div>
      </Dialog>}
    </aside>
  );
}
