import { redirect } from 'next/navigation';

export default function LegacyIfoodPage() {
  redirect('/admin/integracoes?aba=ifood');
}
