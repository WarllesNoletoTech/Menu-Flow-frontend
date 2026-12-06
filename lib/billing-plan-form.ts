export type TierForm = { min: string; max: string; amount: string };

/** Accept plain decimal or Brazilian grouped reais; never coerce invalid input to zero. */
export function parseReais(value: string): number {
  const raw = value.trim();
  const normalized = raw.includes(',')
    ? (/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{1,2}$/.test(raw) ? raw.replace(/\./g, '').replace(',', '.') : '')
    : (/^\d+(?:\.\d{1,2})?$/.test(raw) ? raw : '');
  if (!normalized) throw new Error('Informe valores monetários válidos, com até duas casas decimais.');
  const [whole, fraction = ''] = normalized.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) throw new Error('Valor monetário fora do limite permitido.');
  return cents;
}

export function serializeTiers(tiers: TierForm[]) {
  if (!tiers.length) throw new Error('Cadastre ao menos uma faixa.');
  const result = tiers.map(tier => ({ minRevenueCents: parseReais(tier.min), maxRevenueCents: tier.max.trim() ? parseReais(tier.max) : null, amountCents: parseReais(tier.amount) }));
  if (result[0].minRevenueCents !== 0) throw new Error('A primeira faixa deve começar em R$ 0,00.');
  result.forEach((tier, i) => {
    const last = i === result.length - 1;
    if (last !== (tier.maxRevenueCents === null)) throw new Error('Somente a última faixa deve ficar sem limite máximo.');
    if (tier.maxRevenueCents !== null && tier.maxRevenueCents < tier.minRevenueCents) throw new Error('O limite máximo deve ser igual ou superior ao mínimo.');
    if (i && (result[i-1].maxRevenueCents === null || tier.minRevenueCents !== result[i-1].maxRevenueCents! + 1)) throw new Error('As faixas devem ser contínuas, sem lacunas nem sobreposição.');
  });
  return result;
}
