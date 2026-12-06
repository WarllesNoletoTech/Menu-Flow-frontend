export const developmentFeeModeLabels = {
  ALL_DIGITAL: 'Todos os pedidos digitais',
  AI_ONLY: 'Somente pedidos realizados pela IA',
};

export type DevelopmentSettingsForm = {
  developmentFeeEnabled: boolean;
  developmentFeeMode: keyof typeof developmentFeeModeLabels;
  aiEnabled: boolean;
};

export type DevelopmentSettings = DevelopmentSettingsForm & {
  developmentFeeCents: number;
};

export function parseDevelopmentFeeCents(input: string): number | null {
  const parts = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(input.trim());
  if (!parts) return null;
  const cents = Number(parts[1] + (parts[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatDevelopmentFee(cents: number, format: 'currency' | 'input' = 'currency'): string {
  const amount = BigInt(cents);
  const reais = amount / 100n;
  const fraction = String(amount % 100n).padStart(2, '0');
  if (format === 'input') return `${reais},${fraction}`;
  return currency.formatToParts(reais).map((part) => part.type === 'fraction' ? fraction : part.value).join('');
}
