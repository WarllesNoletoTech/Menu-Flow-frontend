'use client';

import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePwaInstall } from './PwaInstallContext';
import { useAuth } from '../AuthProvider';

export function PwaInstallPrompt() {
  const pathname = usePathname();
  const { user } = useAuth();
  const { canInstall, installed, standalone, install, mode } = usePwaInstall();
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (canInstall) setHidden(false);
  }, [canInstall, mode]);

  if (!canInstall || installed || standalone || hidden || (mode === 'garcom' && !user?.permissions?.includes('TABLES_VIEW') && !['KITCHEN','BAR','CASHIER'].includes(user?.employeePosition??'')) || pathname.endsWith('/empresa/instalar-app') || pathname.endsWith('/funcionario/instalar-app')) return null;

  const merchant = mode === 'lojista';
  const waiter = mode === 'garcom';

  const startInstall = async () => {
    const choice = await install();
    if (choice !== 'accepted') setHidden(true);
  };

  return (
    <aside
      role="region"
      aria-label={mode==='entregador'?'Instalar Menu Flow Entregador':merchant ? 'Instalar Menu Flow Lojista' : waiter ? 'Instalar Menu Flow Garçom' : 'Instalar Menu Flow'}
      className="mf-install-prompt mf-panel mx-3 my-3 grid w-auto max-w-[470px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 p-3 shadow-lg lg:ml-auto lg:mr-5 lg:flex"
    >
      <img src="/assets/branding/menu-flow-icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl object-contain" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-black text-stone-900">{mode==='entregador'?'Instalar Menu Flow Entregador':merchant ? 'Instalar Menu Flow Lojista' : waiter ? 'Instalar Menu Flow Garçom' : 'Instalar Menu Flow'}</p>
        <p className="mt-0.5 text-xs font-medium text-stone-500">
          {merchant ? 'Abra direto no painel da sua loja no celular ou PC.' : waiter ? 'Abra direto no controle de mesas no celular do garçom.' : 'Use como aplicativo no seu celular ou PC.'}
        </p>
      </div>
      <button
        type="button"
        onClick={() => void startInstall()}
        className="mf-button mf-button--primary col-start-2 row-start-2 justify-self-start sm:col-auto sm:row-auto"
      >
        Instalar
      </button>
      <button
        type="button"
        aria-label="Fechar aviso de instalação"
        onClick={() => setHidden(true)}
        className="col-start-3 row-start-1 grid size-11 shrink-0 place-items-center rounded-xl text-text-secondary hover:bg-background sm:col-auto sm:row-auto"
      >
        <X size={18} aria-hidden />
      </button>
    </aside>
  );
}
