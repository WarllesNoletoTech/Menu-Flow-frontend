export type SignupSession = { wabaId: string; phoneNumberId: string; coexistence: boolean };
export type SignupEvent = { kind: 'finish'; session: SignupSession } | { kind: 'cancel' } | { kind: 'error' };
const id = /^\d{5,30}$/;
export function parseSignupEvent(origin: string, raw: unknown): SignupEvent | null {
  // Do not accept lookalike hostnames or insecure origins.
  if (origin !== 'https://www.facebook.com' && origin !== 'https://web.facebook.com' && origin !== 'https://facebook.com') return null;
  let value: any;
  try { value = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; }
  if (value?.type !== 'WA_EMBEDDED_SIGNUP') return null;
  if (value.event === 'CANCEL') return { kind: 'cancel' };
  if (value.event === 'ERROR') return { kind: 'error' };
  if (!['FINISH','FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING'].includes(value.event)) return null;
  const data = value.data || {};
  // v5 uses messaging_account_ids, v4 uses waba_id. Only a single WhatsApp number is supported per store.
  const ids = Array.isArray(data.messaging_account_ids) && data.messaging_account_ids.length ? data.messaging_account_ids : [data.waba_id];
  if (ids.length !== 1 || typeof ids[0] !== 'string' || !id.test(ids[0]) || typeof data.phone_number_id !== 'string' || !id.test(data.phone_number_id)) return { kind: 'error' };
  return { kind: 'finish', session: { wabaId: ids[0], phoneNumberId: data.phone_number_id, coexistence: data.is_on_biz_app === true || value.event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING' } };
}
export function signupOptions(configId: string) {
  return { config_id: configId, response_type: 'code', override_default_response_type: true, extras: { version: 'v5' } };
}
