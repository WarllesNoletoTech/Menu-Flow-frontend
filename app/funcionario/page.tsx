'use client';

import { ArrowUpRight, ReceiptText, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import {canVisit,landing} from '../../lib/auth';
import { useAuth } from '../../components/AuthProvider';
import { LoadingState, PageHeader } from '../../components/ui/dashboard';

const positions: Record<string, string> = { WAITER: 'Garçom', KITCHEN: 'Cozinha', BAR: 'Bar', CASHIER: 'Caixa', MANAGER: 'Gerente', STOCK:'Estoquista', ATTENDANT:'Atendente', OTHER: 'Funcionário' };

export default function Page() {
  const { user } = useAuth();
  const router = useRouter();
  const position = user?.employeePosition ?? 'OTHER';
  const home=user?landing(user):'/funcionario';
  useEffect(()=>{if(home!=='/funcionario')router.replace(home)},[router,home]);
  if(home!=='/funcionario')return <LoadingState label="Abrindo operação"/>;
  return <section className="mx-auto max-w-5xl space-y-5">
    <PageHeader title={user?.name ? `Olá, ${user.name.split(' ')[0]}` : 'Área da equipe'} description={positions[position] ?? positions.OTHER} />
    <div className="grid gap-3 sm:grid-cols-2">
      {[
        { href: '/funcionario/pedidos', label: 'Pedidos da loja', description: 'Consulte os pedidos do estabelecimento vinculado à sua conta.', icon: ReceiptText },
        { href: '/funcionario/conta', label: 'Minha conta', description: 'Consulte e atualize seu perfil.', icon: UserRound },
        { href: '/funcionario/mesas',label:'Mesas e produção',description:'Acompanhe as comandas e a fila de preparo.',icon:ReceiptText },
        { href: '/funcionario/estoque',label:'Estoque',description:'Consulte os saldos e anote movimentos.',icon:ReceiptText },
      ].filter(link=>user&&canVisit(user,link.href)).map(({ href, label, description, icon: Icon }) => <Link className="mf-card flex items-start gap-3 p-5 hover:border-primary/40" href={href} key={href}>
        <span className="mf-icon-box"><Icon size={19} aria-hidden /></span>
        <div className="min-w-0 flex-1"><h2 className="font-extrabold">{label}</h2><p className="mt-1 text-sm text-text-secondary">{description}</p></div>
        <ArrowUpRight size={17} className="shrink-0 text-text-secondary" aria-hidden />
      </Link>)}
    </div>
  </section>;
}
