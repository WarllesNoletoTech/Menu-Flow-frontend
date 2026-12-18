import type {BindingState} from '../../lib/logistics-routing';
export const modes: Record<string, string> = {
  OWN: 'App de entregadores Menu Flow',
  RAPPIDEX: 'Rappidex',
  MANUAL: 'Entrega manual',
  LEGACY: 'Modalidade não definida',
  UNKNOWN:'Aguardando confirmação da modalidade',
};
export const money = (value = 0) => (value / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const when = (value: string) =>
  new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
export type Job = {
  id: string;
  version: number;
  number: string;
  source: string;
  label: string;
  stage: string;
  readyConfirmed?:boolean;
  ready: string;
  closed?: string;
  price?: number;
  fee?: number;
  neighborhood: string;
  driver?: string;
  driverName?: string;
  late?: boolean;
  issue?: string;
  issueAt?: string;
  reportedBy?: string;
  handover?: import('./DeliveryActions').Delivery;
  error?: string;
  code?: boolean;
  test?:boolean;
  logistics?:{step:number;pending?:string;pendingAt?:string;codeRequested:boolean;retryAt?:string;verified:boolean};
  destination?: {
    address: string;
    mapUrl?: string;
    phone: string;
    notes: string;
    payment: string;
    collect?: number;
    change?: number;
  };
};
export type Entry = {
  _id: string;
  number: string;
  name: string;
  type: string;
  at: string;
  paidAt?: string;
  amount: number;
};
export type Person = {
  id: string;
  name: string;
  vehicle?: string;
  plate?: string;
  pix?: string;
  email?: string;
  phone?: string;
  whatsapp?: string;
  photo?: string;
  pay: string;
  active: boolean;
  available: boolean;
  limit: number;
  count: number;
};
export type Config = {
  mode: string;
  revision: number;
  automatic?: boolean;
  routing?: {menuFlow:BindingState;ifood:BindingState;merchantId?:string;checkedAt?:string};
  autoRelease: boolean;
  requireCode: boolean;
  delayMinutes: number;
  enabled: boolean;
  legacy: boolean;
};
export type Snapshot = {
  config?: Config;
  store: string;
  storePhone?:string;
  pickup: string;
  available?: boolean;
  jobs: Job[];
  people: Person[];
  entries: Entry[];
  alerts: { at: string; text: string }[];
  start: string;
  end: string;
  daily: number;
  hasMore: boolean;
  stats?: { fees: number; minutes: number; total: number };
  gains?: { amount: number; paid: number; pending: number; day: number; week: number; month: number };
};
export type Mutation = (path: string, body: object, success?: string, method?: string) => Promise<void>;
export const running = ['ASSIGNED', 'PICKED', 'OUT', 'ARRIVED', 'VERIFYING'];
export const origin: Record<string, string> = {
  WEB: 'Cardápio digital',
  AI: 'IA do WhatsApp',
  POS: 'Manual',
  IFOOD: 'iFood',
};
export const errorText = (e: unknown) =>
  e instanceof Error ? e.message : 'Não foi possível concluir a operação.';
