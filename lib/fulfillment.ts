export type DeliveryContract = { deliveryEnabled: boolean; deliveryAvailable: boolean; deliveryZones: Array<{ active?: boolean }> };

export function canOfferDelivery(restaurant: DeliveryContract) {
  return restaurant.deliveryEnabled === true && restaurant.deliveryAvailable === true && restaurant.deliveryZones.some((zone) => zone.active !== false);
}

export type CheckoutAddressDraft = { zipCode: string; street: string; number: string; neighborhood: string; complement: string; reference: string };
export type SavedDeliveryAddress = Omit<CheckoutAddressDraft, 'complement' | 'reference'> & {
  _id: string; label: string; city: string; state: string; complement?: string; reference?: string; primary?: boolean;
};
type DeliveryArea = { city?: string; state?: string; deliveryZones: Array<{ _id: string; name: string; coverageType?: 'ALL' | 'SPECIFIC'; active?: boolean }> };

/** Resolve a saved address into a fresh checkout draft; never edit the account's address in place. */
export function selectDeliveryAddress(saved: SavedDeliveryAddress | undefined, area: DeliveryArea):
  { ok: true; address: CheckoutAddressDraft; zoneId: string } | { ok: false; error: string } {
  const zones = area.deliveryZones.filter(zone => zone.active !== false);
  const universal = zones.find(zone => zone.coverageType === 'ALL');
  if (!saved) return { ok: true, address: { zipCode: '', street: '', number: '', neighborhood: '', complement: '', reference: '' }, zoneId: universal?._id ?? '' };
  const samePlace = (a: unknown, b: unknown) => typeof a === 'string' && typeof b === 'string' && Boolean(a.trim()) && Boolean(b.trim()) && a.trim().localeCompare(b.trim(), 'pt-BR', { sensitivity: 'base' }) === 0;
  if (!samePlace(saved.city, area.city) || !samePlace(saved.state, area.state)) {
    return { ok: false, error: 'Este endereço está fora da cidade atendida pelo estabelecimento.' };
  }
  const zone = universal ?? zones.find(candidate => samePlace(candidate.name, saved.neighborhood));
  if (!zone) return { ok: false, error: 'O bairro deste endereço não está na área de entrega do estabelecimento.' };
  return {
    ok: true,
    zoneId: zone._id,
    address: {
      zipCode: saved.zipCode,
      street: saved.street,
      number: saved.number,
      neighborhood: universal ? saved.neighborhood : zone.name,
      complement: saved.complement ?? '',
      reference: saved.reference ?? '',
    },
  };
}
