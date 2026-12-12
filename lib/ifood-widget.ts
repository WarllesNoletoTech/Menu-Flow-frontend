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

// The 60px button sits 16px from the viewport edges, even when the SDK
// reserves extra space for notifications. Only test the outer frame surfaces.
export function ifoodLauncher(width: number, height: number,
  frameAt: (x: number, y: number) => HTMLIFrameElement | null) {
  const radius = 30;
  const center = radius + 16;
  const frame = frameAt(width - center, height - center);
  if (!frame) return null;
  const rect = frame.getBoundingClientRect();
  if (rect.width < radius * 2 || rect.height < radius * 2) return null;
  // An open panel occupies the area above and to the left of the button.
  // It may share the launcher frame or have its own frame. Keep the chevron.
  if (frameAt(Math.max(0, width - 200), Math.max(0, height - 400))) return null;
  const x = Math.max(rect.left + radius, Math.min(width - center, rect.right - radius));
  const y = Math.max(rect.top + radius, Math.min(height - center, rect.bottom - radius));
  return frameAt(x, y) === frame ? { frame, left: x - radius, top: y - radius } : null;
}
