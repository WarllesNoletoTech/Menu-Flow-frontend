export type WidgetConfig = { widgetId: string; name: string; enabled: boolean; revision: number };
export type MerchantWidget = {
  pdvEnabled?: boolean; restaurantId: string; merchantId: string; enabled: boolean; config: WidgetConfig | null;
};

export const validUuid = (value: unknown): value is string =>
  typeof value === 'string' && /^(?!00000000-0000-0000-0000-000000000000$)[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export const environmentWidgetId = process.env.NEXT_PUBLIC_IFOOD_WIDGET_ID?.trim();
const registeredWidgetId = 'e319f326-d9b7-44d8-85b3-432be95e73df';

// Only an explicit null from a successful response means "never configured".
export function resolveWidget(config: WidgetConfig | null): WidgetConfig {
  if (config === null) return {
    name: 'Menu Flow - Atendimento iFood', widgetId: environmentWidgetId || registeredWidgetId, enabled: true, revision: 0,
  };
  if (!config || typeof config.enabled !== 'boolean' || typeof config.name !== 'string'
    || typeof config.widgetId !== 'string' || !Number.isSafeInteger(config.revision) || config.revision < 1) {
    throw new Error('A configuração do iFood está incompleta. Atualize os dados.');
  }
  return config;
}

export function widgetParameters(data: MerchantWidget, restaurantId: string) {
  if (!restaurantId || data.restaurantId !== restaurantId || data.enabled !== true || !validUuid(data.merchantId)) return null;
  const config = resolveWidget(data.config);
  if (!config.enabled || !validUuid(config.widgetId)) return null;
  return { widgetId: config.widgetId, merchantIds: [data.merchantId], autoShow: false };
}
