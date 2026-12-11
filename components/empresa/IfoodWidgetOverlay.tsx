'use client';

import { useEffect, useState } from 'react';
import { useEmpresa } from './EmpresaContext';

// Registered in the iFood Developer Portal -> Widgets -> Embed Code.
// A widget ID is public and can be used as a default; environments can override it.
// Never place an iFood clientSecret in frontend source or NEXT_PUBLIC variables.
const widgetId = process.env.NEXT_PUBLIC_IFOOD_WIDGET_ID?.trim() || 'e319f326-d9b7-44d8-85b3-432be95e73df';
const widgetScript = 'https://widgets.ifood.com.br/widget.js';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type IfoodWidgetApi = {
  init: (config: { widgetId: string; merchantIds: string[]; autoShow?: boolean }) => void;
  show: () => void;
  hide: () => void;
  ready?: Promise<unknown>;
};
declare global {
  interface Window {
    iFoodWidget?: IfoodWidgetApi;
    __menuFlowIfoodWidgetMerchant?: string;
  }
}

/**
 * Official floating iFood overlay. Its own OAuth, cookies and permissions remain
 * under iFood's control. No access to customer chat messages is requested here.
 * Render only in a merchant-authenticated shell; never in a public checkout.
 */
export function IfoodWidgetOverlay() {
  const { establishment } = useEmpresa();
  const merchantId = establishment?.ifoodWidgetEnabled ? establishment.ifoodWidgetMerchantId?.trim() : undefined;
  const [error, setError] = useState('');
  useEffect(() => {
    if (!widgetId || !merchantId || !uuid.test(merchantId)) {
      // The authenticated shell can remain mounted when the store changes.
      window.iFoodWidget?.hide();
      return;
    }

    let active = true;
    const initialize = () => {
      if (!active || !window.iFoodWidget) return;
      try {
        if (window.__menuFlowIfoodWidgetMerchant === merchantId) {
          window.iFoodWidget.show();
          return;
        }
        // iFood doesn't support multiple simultaneous merchant sessions in browser tabs.
        // Reinitialization must contain a valid merchant ID, never an empty list.
        window.iFoodWidget.init({ widgetId, merchantIds: [merchantId], autoShow: true });
        window.__menuFlowIfoodWidgetMerchant = merchantId;
      } catch {
        setError('Não foi possível inicializar o widget oficial do iFood.');
      }
    };

    const existing = document.querySelector<HTMLScriptElement>('script[data-menu-flow-ifood-widget]');
    if (existing) {
      if (window.iFoodWidget) initialize();
      else existing.addEventListener('load', initialize, { once: true });
    } else {
      const script = document.createElement('script');
      script.src = widgetScript;
      script.async = true;
      script.dataset.menuFlowIfoodWidget = 'true';
      script.addEventListener('load', initialize, { once: true });
      script.addEventListener('error', () => {
        if (active) setError('O iFood não pôde ser carregado. Verifique conexão e bloqueadores.');
      }, { once: true });
      document.head.appendChild(script);
    }
    return () => {
      active = false;
      window.iFoodWidget?.hide();
      // Preserve the official widget and its local session, as required by iFood.
    };
  }, [merchantId]);
  if (!error) return null;
  return <div role="alert" className="fixed bottom-4 left-4 z-40 max-w-sm rounded-xl bg-surface p-3 text-sm shadow-lg">{error}</div>;
}
