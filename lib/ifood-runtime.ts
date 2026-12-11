import { getSession } from './auth';
import { validUuid } from './ifood-widget';

type Parameters = { widgetId: string; merchantIds: string[]; autoShow: boolean };
type Widget = {
  init: (options: Parameters) => void | Promise<void>;
  show: () => void;
  hide: () => void;
  ready?: Promise<unknown>;
};
declare global {
  interface Window { iFoodWidget?: Widget }
}

const widgetScript = 'https://widgets.ifood.com.br/widget.js';
let loading: Promise<Widget> | undefined;
let initialized: { identity: string; ready: Promise<void> } | undefined;

function loadScript() {
  if (window.iFoodWidget) return Promise.resolve(window.iFoodWidget);
  if (!loading) loading = new Promise<Widget>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = widgetScript;
    script.async = true;
    function fail() {
      script.remove();
      loading = undefined;
      reject(new Error('O iFood não pôde ser carregado. Confira a conexão e os bloqueadores.'));
    }
    script.onload = () => window.iFoodWidget ? resolve(window.iFoodWidget) : fail();
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

// One active widget across same-origin tabs. Never reuse another account's
// instance, alter the official iframe or try to clear the iFood session.
export function mountIfoodWidget(userId: string, restaurantId: string, widgetId: string, merchantId: string,
  report: (message: string) => void) {
  const token = getSession()?.accessToken;
  let active = true;
  let owned: Widget | undefined;
  let release: (() => void) | undefined;
  const current = () => {
    const session = getSession();
    return active && !!token && session?.accessToken === token && session.user.id === userId
      && session.user.role === 'RESTAURANT_ADMIN' && session.user.restaurantId === restaurantId;
  };
  if (!current() || !validUuid(widgetId) || !validUuid(merchantId)) return;
  if (!navigator.locks) {
    report('Use um navegador atualizado em HTTPS para abrir o widget com segurança em uma única aba.');
    return;
  }
  const identity = JSON.stringify([userId, restaurantId, widgetId, merchantId]);
  const stop = () => {
    active = false;
    try { owned?.hide(); } finally { release?.(); }
  };
  void navigator.locks.request('menu-flow-ifood-widget', { ifAvailable: true }, async lock => {
    if (!current()) return;
    if (!lock) {
      report('O widget está em outra aba. Feche-a e tente novamente. Para outra loja, use um perfil separado do navegador.');
      return;
    }
    const done = new Promise<void>(resolve => { release = resolve; });
    const widget = await loadScript();
    if (!current()) return;
    if (initialized && initialized.identity !== identity) {
      report('O vínculo ou o Widget ID mudou. Recarregue o painel para abrir uma nova sessão do widget.');
      return;
    }
    owned = widget;
    if (!initialized) {
      const ready = (async () => {
        await widget.init({ widgetId, merchantIds: [merchantId], autoShow: false });
        await widget.ready;
      })();
      initialized = { identity, ready };
    }
    await initialized.ready;
    if (!current()) return;
    widget.show();
    await done;
  }).catch(() => {
    if (current()) {
      stop();
      report('Não foi possível iniciar o widget do iFood. Confira a conexão e recarregue o painel.');
    }
  });
  return stop;
}
