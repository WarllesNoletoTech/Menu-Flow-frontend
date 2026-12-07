'use client';

import { getSession } from './auth';

const DEFAULT_ONESIGNAL_APP_ID = '2a519701-a888-4d97-90e3-e345d2dd3bea';
const DEFAULT_SAFARI_WEB_ID = 'web.onesignal.auto.37a647a2-1bdc-46a8-a505-4f4cc6400a46';
const ONESIGNAL_SCRIPT_ID = 'menu-flow-onesignal-sdk';
const ONESIGNAL_SCRIPT_URL = 'https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';

export type OneSignalSdk = {
  init: (options: Record<string, unknown>) => Promise<void>;
  login: (externalId: string) => Promise<void>;
  logout: () => Promise<void>;
  Notifications: {
    isPushSupported: () => boolean;
    requestPermission: () => Promise<void>;
    permission: boolean;
  };
  User: {
    externalId?: string | null;
    PushSubscription: {
      id?: string | null;
      token?: string | null;
      optedIn: boolean;
      optIn: () => Promise<void>;
      optOut: () => Promise<void>;
    };
  };
};

declare global {
  interface Window {
    OneSignalDeferred?: Array<(oneSignal: OneSignalSdk) => void | Promise<void>>;
    __menuFlowOneSignalInitialized?: boolean;
    __menuFlowOneSignalRuntime?: {
      scriptPromise?: Promise<void>;
      initPromise?: Promise<void>;
    };
  }
}

// Compartilhado por todos os módulos/chunks desta página, inclusive após HMR.
function runtime() {
  return window.__menuFlowOneSignalRuntime ??= {};
}

export function oneSignalAppId() {
  return process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID?.trim() || DEFAULT_ONESIGNAL_APP_ID;
}

function browserGranted() { return typeof Notification !== 'undefined' && Notification.permission === 'granted'; }

function safariWebId() {
  return process.env.NEXT_PUBLIC_ONESIGNAL_SAFARI_WEB_ID?.trim() || DEFAULT_SAFARI_WEB_ID;
}

function ensureScript() {
  if (typeof window === 'undefined') return Promise.resolve();
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  const state = runtime();
  if (state.scriptPromise) return state.scriptPromise;
  if (document.getElementById(ONESIGNAL_SCRIPT_ID)) return Promise.resolve();

  state.scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.id = ONESIGNAL_SCRIPT_ID;
    script.src = ONESIGNAL_SCRIPT_URL;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => { script.remove(); delete state.scriptPromise; reject(new Error('Não foi possível carregar o OneSignal. Confira a conexão e os bloqueadores do navegador.')); };
    document.head.appendChild(script);
  });
  return state.scriptPromise;
}

function initialize(oneSignal: OneSignalSdk) {
  if (window.__menuFlowOneSignalInitialized) return Promise.resolve();
  const state = runtime();
  if (state.initPromise) return state.initPromise;
  // Publica a Promise antes de executar o SDK. O SDK pode marcar init como
  // chamado mesmo se alguma etapa posterior falhar. Não repetir init na
  // mesma página nem tratar "already initialized" como sucesso fictício.
  state.initPromise = Promise.resolve().then(() => oneSignal.init({
    appId: oneSignalAppId(),
    safari_web_id: safariWebId(),
    serviceWorkerPath: 'push/onesignal/OneSignalSDKWorker.js',
    serviceWorkerParam: { scope: '/push/onesignal/' },
    autoResubscribe: true,
    notifyButton: { enable: false },
    persistNotification: true,
    notificationClickHandlerMatch: 'origin',
    notificationClickHandlerAction: 'navigate',
    welcomeNotification: {
      title: '🎉 Bem-vindo às notificações do Menu Flow!',
      message: 'Pronto! Você receberá avisos de novos pedidos e atualizações importantes da sua operação.',
    },
  })).then(() => {
    window.__menuFlowOneSignalInitialized = true;
  }).catch((error: unknown) => {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Não foi possível iniciar o OneSignal: ${detail}. Recarregue a página antes de tentar novamente.`);
  });
  return state.initPromise;
}

export async function withOneSignal<T>(callback: (oneSignal: OneSignalSdk) => Promise<T> | T): Promise<T> {
  if (typeof window === 'undefined') throw new Error('OneSignal só está disponível no navegador.');
  window.OneSignalDeferred = window.OneSignalDeferred || [];
  return new Promise<T>((resolve, reject) => {
    let expired = false;
    const timer = window.setTimeout(() => {
      expired = true;
      reject(new Error('O OneSignal não respondeu. Verifique a configuração do domínio e a conexão do navegador.'));
    }, 35000);
    const finish = () => window.clearTimeout(timer);
    window.OneSignalDeferred!.push(async (oneSignal) => {
      if (expired) return;
      try {
        await initialize(oneSignal);
        if (!expired) resolve(await callback(oneSignal));
      } catch (error) {
        if (!expired) reject(error);
      } finally { finish(); }
    });
    void ensureScript().catch(error => { expired = true; finish(); reject(error); });
  });
}

export function operationalExternalId(userId: string) {
  return `mf-staff:${userId}`;
}

export async function identifyCurrentStaffInOneSignal() {
  const session = getSession();
  if (!session || session.user.role === 'CUSTOMER') return false;
  await withOneSignal(async (oneSignal) => {
    const externalId = operationalExternalId(session.user.id);
    if (oneSignal.User.externalId !== externalId) await oneSignal.login(externalId);
  });
  return true;
}

export async function oneSignalPushState() {
  return withOneSignal(async (oneSignal) => ({
    supported: oneSignal.Notifications.isPushSupported(),
    permission: oneSignal.Notifications.permission,
    optedIn: Boolean(oneSignal.User.PushSubscription.optedIn),
    subscriptionId: oneSignal.User.PushSubscription.id || null,
  }));
}

export async function optInCurrentStaff() {
  const session = getSession();
  if (!session || session.user.role === 'CUSTOMER') throw new Error('Entre como administrador ou lojista para ativar notificações.');
  return withOneSignal(async (oneSignal) => {
    if (!oneSignal.Notifications.isPushSupported()) throw new Error('Este navegador não oferece notificações push.');
    const externalId = operationalExternalId(session.user.id);
    if (oneSignal.User.externalId !== externalId) await oneSignal.login(externalId);
    if (!oneSignal.Notifications.permission && !browserGranted()) {
      await oneSignal.Notifications.requestPermission();
      if (!oneSignal.Notifications.permission && !browserGranted()) throw new Error('Permissão de notificações não concedida. Libere os avisos nas configurações deste site.');
    }
    await oneSignal.User.PushSubscription.optIn();
    // O SDK pode levar alguns instantes para receber o Subscription ID após o
    // usuário aceitar a permissão. Aguarda a confirmação antes de dizer que
    // este aparelho está realmente inscrito.
    for (let attempt = 0; attempt < 60; attempt += 1) {
      if (oneSignal.User.PushSubscription.optedIn && oneSignal.User.PushSubscription.id) return true;
      await new Promise((resolve) => window.setTimeout(resolve, 250));
    }
    throw new Error('O navegador permitiu notificações, mas o OneSignal ainda não confirmou a inscrição. Confira o domínio Web Push e tente novamente.');
  });
}

export async function optOutCurrentDevice() {
  return withOneSignal(async (oneSignal) => {
    await oneSignal.User.PushSubscription.optOut();
    return true;
  });
}

export async function logoutOperationalOneSignal() {
  try {
    await withOneSignal(async (oneSignal) => {
      await oneSignal.logout();
    });
  } catch {
    // Logout da aplicação não deve falhar caso o SDK esteja indisponível.
  }
}
