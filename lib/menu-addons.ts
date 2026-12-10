type Addon = { _id: string; name: string; price: number; priceCents?: number };
export type MenuAddonGroup = {
  _id: string; name: string; required: boolean; min: number; max: number;
  pricingMode?: 'SUM' | 'MAX'; addons: Addon[];
};
export type MenuAddonSelection = { groupId: string; addonId: string };

export function addonAmount(addon: Addon) {
  return (addon.priceCents ?? Math.round(addon.price * 100)) / 100;
}

export function restoreMenuAddons(groups: MenuAddonGroup[], saved: unknown): MenuAddonSelection[] | undefined {
  if (!Array.isArray(saved)) return;
  const selections: MenuAddonSelection[] = [];
  for (const entry of saved) {
    const matches = groups.flatMap(group => group.addons
      .filter(addon => typeof entry === 'string' ? addon.name === entry : group._id === entry?.groupId && addon._id === entry?.addonId)
      .map(addon => ({ groupId: group._id, addonId: addon._id })));
    if (matches.length !== 1) return;
    const match = matches[0];
    if (selections.some(selection => selection.groupId === match.groupId && selection.addonId === match.addonId)) return;
    selections.push(match);
  }
  return selections;
}

export function menuAddonPrice(product: { addonGroups?: MenuAddonGroup[] }, selections: MenuAddonSelection[]) {
  return (product.addonGroups ?? []).reduce((total, group) => {
    const prices = group.addons.filter(addon => selections.some(selection =>
      selection.groupId === group._id && selection.addonId === addon._id,
    )).map(addonAmount);
    if (group.pricingMode === 'MAX') return total + Math.max(0, ...prices);
    return total + prices.reduce((sum, price) => sum + price, 0);
  }, 0);
}

export function menuAddonKey(selections: MenuAddonSelection[]) {
  return selections.map(({ groupId, addonId }) => `${groupId}:${addonId}`).sort().join(',');
}

export function menuAddonLabels(groups: MenuAddonGroup[], selections: MenuAddonSelection[]) {
  return groups.flatMap(group => group.addons
    .filter(addon => selections.some(selection => selection.groupId === group._id && selection.addonId === addon._id))
    .map(addon => `${group.name}: ${addon.name}`));
}
