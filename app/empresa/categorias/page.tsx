import { redirect } from 'next/navigation';

export default function Page() {
  redirect('/empresa/cardapio?tab=categories');
}
