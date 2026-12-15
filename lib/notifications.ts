'use client';

import {apiUrl} from './api';
import {getSession as staffSession} from './auth';
import { authenticatedRequest } from './authenticated-request';
import {
  identifyCurrentStaffInOneSignal,
  logoutOperationalOneSignal,
  oneSignalPushState,
  oneSignalAppId,
  optInCurrentStaff,
  optOutCurrentDevice,
} from './onesignal';

export type NotificationPreferences = {
  enabled: boolean;
  newOrder: boolean;
  orderCancelled: boolean;
  orderStatus: boolean;
};

export type NotificationSettingsResponse = NotificationPreferences & {
  deviceCount: number;
  publicKey: string | null;
  pushAvailable: boolean;
  provider?: 'onesignal';
  oneSignalAppId?: string;
};

export const defaultNotificationPreferences: NotificationPreferences = {
  enabled: true,
  newOrder: true,
  orderCancelled: true,
  orderStatus: false,
};

const DISABLED_KEY = 'menu-flow.onesignal-device-disabled.v1';
function deviceDisabled() { try { return localStorage.getItem(DISABLED_KEY) === '1'; } catch { return false; } }
function setDeviceDisabled(value: boolean) { try { if(value) localStorage.setItem(DISABLED_KEY, '1'); else localStorage.removeItem(DISABLED_KEY); } catch { /* storage can be unavailable */ } }
function checkApp(settings: NotificationSettingsResponse) { if (settings.oneSignalAppId && settings.oneSignalAppId !== oneSignalAppId()) throw new Error('O App ID do OneSignal no frontend difere do backend. Verifique NEXT_PUBLIC_ONESIGNAL_APP_ID e ONESIGNAL_APP_ID.'); }

const DEVICE_ID_KEY = 'menu-flow.onesignal-device-id.v1';

function currentDeviceId() {
  if (typeof window === 'undefined') return '';
  const existing = localStorage.getItem(DEVICE_ID_KEY)?.trim();
  if (existing) return existing;
  const generated = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `mf-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  localStorage.setItem(DEVICE_ID_KEY, generated);
  return generated;
}

async function saveCurrentOneSignalSubscription() {
  const state = await oneSignalPushState();
  if (!state.supported || !state.permission || !state.optedIn || !state.subscriptionId) return false;
  await authenticatedRequest('/notifications/onesignal/subscriptions', {
    method: 'POST',
    body: JSON.stringify({
      subscriptionId: state.subscriptionId,
      deviceId: currentDeviceId(),
    }),
  });
  return true;
}

async function removeCurrentOneSignalSubscription(subscriptionId: string | null | undefined) {
  if (!subscriptionId) return;
  await authenticatedRequest('/notifications/onesignal/subscriptions', {
    method: 'DELETE',
    body: JSON.stringify({
      subscriptionId,
      deviceId: currentDeviceId(),
    }),
  }).catch(() => undefined);
}

export function getNotificationPreferences() {
  return authenticatedRequest<NotificationSettingsResponse>('/notifications/preferences');
}

export function updateNotificationPreferences(changes: Partial<NotificationPreferences>) {
  return authenticatedRequest<NotificationSettingsResponse>('/notifications/preferences', {
    method: 'PATCH',
    body: JSON.stringify(changes),
  });
}

export function notificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission() {
  if (notificationPermission() === 'unsupported') return 'unsupported' as const;
  return Notification.requestPermission();
}

export async function hasActivePushSubscription() {
  if (deviceDisabled()) return false;
  try {
    const state = await oneSignalPushState();
    return state.supported && state.permission && state.optedIn && Boolean(state.subscriptionId);
  } catch {
    return false;
  }
}

/**
 * Revalida a identidade do lojista/admin no OneSignal e registra o Subscription
 * ID real no backend. O backend envia diretamente para esse ID, portanto a
 * entrega não depende de o painel estar aberto nem do socket do navegador.
 */
export async function ensureCurrentDeviceSubscription(_publicKey?: string | null) {
  if (deviceDisabled()) return false;
  await identifyCurrentStaffInOneSignal();
  let active = await hasActivePushSubscription();
  if (!active && notificationPermission() === 'granted') {
    active = await optInCurrentStaff();
  }
  if (!active) return false;
  return saveCurrentOneSignalSubscription();
}

export async function subscribeCurrentDevice(settings?: NotificationSettingsResponse) {
  if (settings) checkApp(settings);
  if (notificationPermission() === 'default') {
    // Solicite a permissão diretamente no clique, antes de aguardar rede/SDK.
    const permission = await requestNotificationPermission();
    if (permission !== 'granted') throw new Error('Permissão não concedida. Libere notificações nas configurações do navegador.');
  }
  const enabled = await optInCurrentStaff();
  if (!enabled) throw new Error('Não foi possível ativar as notificações push neste dispositivo.');
  const saved = await saveCurrentOneSignalSubscription();
  if (!saved) throw new Error('O OneSignal não confirmou a inscrição deste dispositivo. Tente novamente.');
  setDeviceDisabled(false);
  return true;
}

export async function unsubscribeCurrentDevice() {
  const state = await oneSignalPushState().catch(() => null);
  await optOutCurrentDevice();
  setDeviceDisabled(true);
  await removeCurrentOneSignalSubscription(state?.subscriptionId);
  return true;
}

/**
 * Ao sair da conta operacional, remove o vínculo deste Subscription ID com o
 * usuário no backend e no OneSignal. A sessão de cliente nunca chama esta rotina.
 */
export async function detachPushSubscriptionOnLogout(accessToken: string) {
  navigator.serviceWorker?.controller?.postMessage({type:'MF_LOGOUT'});
  // The caller clears storage immediately. Never read the next account's token for this DELETE.
  const state=await oneSignalPushState().catch(()=>null);
  if(state?.subscriptionId) {
    try {
      await fetch(apiUrl('/notifications/onesignal/subscriptions'),{
        method:'DELETE',keepalive:true,cache:'no-store',signal:AbortSignal.timeout(6000),
        headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},
        body:JSON.stringify({subscriptionId:state.subscriptionId,deviceId:currentDeviceId()}),
      });
    }catch{ /* A later registration also transfers device ownership. */ }
  }
  const current=staffSession();
  if(!current||current.accessToken===accessToken)await logoutOperationalOneSignal();
}

export async function syncStaffPushIfAllowed() {
  try {
    // Vincula a sessão operacional ao External ID do OneSignal primeiro. Assim a
    // inscrição continua pertencendo ao lojista/admin mesmo se a leitura das
    // preferências do backend falhar momentaneamente.
    const settings = await getNotificationPreferences();
    if (!settings.pushAvailable) return false;
    checkApp(settings);
    await identifyCurrentStaffInOneSignal();
    if (!settings.enabled || deviceDisabled()) return false;
    let active = await hasActivePushSubscription();
    if (!active && notificationPermission() === 'granted') {
      active = await optInCurrentStaff();
    }
    if (!active) return false;
    return saveCurrentOneSignalSubscription();
  } catch {
    return false;
  }
}

export function sendTestPush() {
  return authenticatedRequest<{ok:boolean;sent:number}>('/notifications/test', { method: 'POST' });
}
