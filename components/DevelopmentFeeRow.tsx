import { formatDevelopmentFee } from '../lib/development-fee';

export function DevelopmentFeeRow({ amountCents = 0 }: { amountCents?: number }) {
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) return null;

  return (
    <p className="flex justify-between gap-3">
      <span>Taxa de desenvolvimento</span>
      <b>{formatDevelopmentFee(amountCents)}</b>
    </p>
  );
}
