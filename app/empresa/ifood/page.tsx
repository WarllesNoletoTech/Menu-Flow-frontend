import { redirect } from 'next/navigation';

// Preserve old bookmarks without keeping a second copy of the diagnostic.
export default function LegacyIfoodPage() {
  redirect('/empresa/integracoes');
}
