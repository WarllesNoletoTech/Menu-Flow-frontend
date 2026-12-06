import type { Metadata } from 'next';
import { ArrowDown, ArrowRight, ArrowUpRight, ChartNoAxesColumn, ClipboardList, ExternalLink, Mail, MessagesSquare, ShoppingBag, Truck, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { BrandLogo } from '../components/BrandLogo';
import { Discovery } from '../components/home/Discovery';
import { Header } from '../components/home/Header';
import { PublicPricing } from '../components/home/PublicPricing';
import { LEGAL_CONTACT_EMAIL } from '../components/legal/LegalPage';
import { WhatsAppIcon } from '../components/WhatsAppIcon';
import { commercialWhatsAppUrl, COMMERCIAL_WHATSAPP_MESSAGE } from '../lib/whatsapp';

export const metadata: Metadata = {
  title: { absolute: 'Menu Flow — Seu negócio em movimento' },
  description: 'Cardápio digital, atendimento pelo WhatsApp, controle de mesas, pedidos, entregas e relatórios em uma plataforma para restaurantes e comércios.',
};

const features = [
  { icon: ClipboardList, title: 'Cardápio digital', description: 'Seu próprio cardápio, com fotos, adicionais, promoções e pedidos online.' },
  { icon: ShoppingBag, title: 'Gestão de pedidos', description: 'Acompanhe cada etapa da entrega, da retirada e do consumo no salão.' },
  { icon: MessagesSquare, title: 'Atendimento pelo WhatsApp', description: 'Compartilhe o cardápio e use respostas automáticas quando configuradas.' },
  { icon: ChartNoAxesColumn, title: 'Relatórios e gestão', description: 'Consulte vendas, faturamento e cobranças para entender o resultado da operação.' },
  { icon: UsersRound, title: 'Mesas e equipe', description: 'Organize comandas, garçons, cozinha e caixa com acessos por função.' },
  { icon: Truck, title: 'Entrega integrada', description: 'Acompanhe as entregas pela integração com o Rappidex quando habilitada.' },
];

const stages = [
  { icon: Truck, title: 'Entrega', description: 'Em preparo', tone: 'bg-[var(--mf-mint)] text-primary' },
  { icon: ShoppingBag, title: 'Retirada', description: 'Novo pedido', tone: 'bg-gold/20 text-warning' },
  { icon: UsersRound, title: 'Mesa', description: 'Conta solicitada', tone: 'bg-border text-text-secondary' },
];

const workflow = [
  { title: 'Publique seu cardápio', description: 'Configure os produtos, preços e horários de atendimento. Compartilhe o link ou QR Code com os clientes.' },
  { title: 'Receba pedidos', description: 'O consumidor escolhe os produtos e adicionais e consulta o total antes de confirmar o pedido.' },
  { title: 'Organize a operação', description: 'Acompanhe pedidos no painel e use as áreas de salão, cozinha e caixa quando disponíveis para a loja.' },
];

const questions = [
  { question: 'O cliente precisa criar uma conta para pedir?', answer: 'O cardápio permite concluir pedidos como visitante. A conta do cliente reúne endereços e o histórico dos pedidos vinculados ao perfil.' },
  { question: 'Posso usar minha própria marca no cardápio?', answer: 'Sim. O estabelecimento pode configurar sua logomarca, seus banners e as informações exibidas no cardápio.' },
  { question: 'Como funciona a mensalidade?', answer: 'A mensalidade do plano padrão usa faixas do faturamento elegível do mês anterior. As faixas vigentes são atualizadas pelo Menu Flow; acordos individuais podem ter um plano específico.' },
  { question: 'O Menu Flow funciona no celular?', answer: 'Você pode abrir o cardápio no navegador. Os painéis do lojista e do garçom também oferecem instalação como aplicativo em dispositivos compatíveis.' },
];

export default function HomePage() {
  const contactEmail = `mailto:${LEGAL_CONTACT_EMAIL}?subject=${encodeURIComponent('Demonstração do Menu Flow')}`;
  const demoUrl = commercialWhatsAppUrl(process.env.NEXT_PUBLIC_MENU_FLOW_WHATSAPP);
  const whatsapp = commercialWhatsAppUrl(process.env.NEXT_PUBLIC_MENU_FLOW_WHATSAPP, COMMERCIAL_WHATSAPP_MESSAGE);

  return (
    <main className="min-h-screen bg-background">
      <Header />

      <section className="relative isolate overflow-hidden bg-sidebar text-white">
        <div className="pointer-events-none absolute -bottom-[27rem] -right-[15rem] hidden size-[55rem] -rotate-[36deg] rounded-[45%] border-[9rem] border-primary lg:block" aria-hidden="true" />
        <div className="mx-auto grid max-w-[1440px] items-center gap-8 px-5 py-9 sm:px-8 sm:py-14 lg:min-h-[620px] lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:px-[5%] lg:py-20 xl:gap-20">
          <div className="relative min-w-0">
            <p className="inline-flex rounded-full bg-lime px-4 py-2 text-xs font-bold uppercase tracking-wide text-sidebar sm:px-6 sm:text-sm">Menu Flow</p>
            <h1 className="mt-5 max-w-[13ch] text-balance text-[clamp(2.25rem,5.1vw,4.75rem)] font-bold leading-[1.05] tracking-[-0.045em]">Seu negócio em movimento.</h1>
            <p className="mt-5 max-w-[28rem] text-base leading-relaxed text-[color:var(--mf-silver)] sm:mt-7 sm:text-xl xl:text-2xl">Venda mais. Gerencie melhor. Automatize tudo<span className="hidden sm:inline"> com uma plataforma completa para sua operação</span>.</p>
            <div className="mt-7 flex flex-wrap gap-3 sm:mt-9">
              <a href={demoUrl ?? "#contato"} target={demoUrl ? "_blank" : undefined} rel={demoUrl ? "noopener noreferrer" : undefined} aria-label="Solicitar demonstração do Menu Flow" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-lime px-5 text-sm font-bold text-sidebar hover:brightness-95 sm:min-h-14 sm:px-6 sm:text-base">{demoUrl && <WhatsAppIcon size={21}/>}<span>Solicitar demonstração</span> <ArrowRight size={17} aria-hidden="true" /></a>
              <a href="#explorar" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white/10 px-5 text-sm font-bold text-white hover:bg-white/20 sm:min-h-14 sm:px-6 sm:text-base">Explorar lojas <ArrowDown size={17} aria-hidden="true" /></a>
            </div>
          </div>

          <div className="relative min-w-0 rounded-2xl border border-white/25 bg-white p-4 text-sidebar shadow-[0_28px_80px_rgb(0_0_0/.23)] sm:p-6 lg:rounded-3xl lg:p-7" aria-label="Demonstração dos canais de pedido">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <h2 className="text-lg font-bold tracking-tight sm:text-2xl">Pedidos<span className="hidden sm:inline"> em andamento</span></h2>
              <span className="rounded-full bg-[var(--mf-mint)] px-3 py-1 text-xs font-semibold text-primary">Demonstração</span>
            </div>
            <ul className="mt-4 grid gap-2 sm:gap-3">
              {stages.map(({ icon: Icon, title, description, tone }) => (
                <li key={title} className="flex min-w-0 items-center justify-between gap-3 rounded-xl bg-background px-3 py-2.5 sm:px-4 sm:py-3">
                  <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                    <span className={`grid size-8 shrink-0 place-items-center rounded-lg sm:size-10 ${tone}`}><Icon size={17} aria-hidden="true" /></span>
                    <span className="text-sm font-bold sm:text-base">{title}</span>
                  </div>
                  <span className="text-right text-xs font-semibold text-text-secondary sm:text-sm">{description}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section id="recursos" aria-labelledby="features-title" className="mx-auto max-w-[1440px] scroll-mt-6 px-5 py-12 sm:px-8 lg:px-[5%] lg:py-16">
        <h2 id="features-title" className="max-w-4xl text-balance text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">Uma operação mais simples, do início ao fim.</h2>
        <div className="mt-6 grid gap-3 sm:mt-8 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, description }) => (
            <article key={title} className="flex items-start gap-4 rounded-2xl border border-border bg-surface p-4 sm:block sm:p-6">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[var(--mf-mint)] text-primary sm:size-12"><Icon size={23} aria-hidden="true" /></span>
              <div className="min-w-0 sm:mt-4">
                <h3 className="text-base font-bold text-text-primary sm:text-xl">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-text-secondary sm:mt-2 sm:text-base">{description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <Discovery />

      <section id="como-funciona" aria-labelledby="workflow-title" className="mx-auto max-w-[1440px] scroll-mt-6 px-5 py-12 sm:px-8 lg:px-[5%] lg:py-16">
        <div className="grid gap-7 lg:grid-cols-[.8fr_1.2fr] lg:gap-12">
          <div>
            <h2 id="workflow-title" className="text-balance text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">Do cardápio à operação.</h2>
            <a href={demoUrl ?? "#contato"} target={demoUrl ? "_blank" : undefined} rel={demoUrl ? "noopener noreferrer" : undefined} className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-primary hover:underline">Solicitar demonstração <ArrowUpRight size={16} aria-hidden="true" /></a>
          </div>
          <ol className="grid gap-3" role="list">
            {workflow.map(({ title, description }, index) => (
              <li key={title} className="flex items-start gap-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--mf-mint)] font-bold text-primary">{index + 1}</span>
                <div><h3 className="font-bold text-text-primary">{title}</h3><p className="mt-1 text-sm leading-relaxed text-text-secondary">{description}</p></div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <PublicPricing contactHref={demoUrl} />

      <section aria-labelledby="questions-title" className="mx-auto grid max-w-[1440px] gap-7 px-5 py-12 sm:px-8 lg:grid-cols-[.8fr_1.2fr] lg:gap-12 lg:px-[5%] lg:py-16">
        <h2 id="questions-title" className="text-balance text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">Perguntas frequentes.</h2>
        <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
          {questions.map(({ question, answer }) => (
            <details key={question} className="group min-w-0">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 p-4 text-sm font-semibold text-text-primary sm:px-5 sm:text-base [&::-webkit-details-marker]:hidden">{question}<span aria-hidden="true" className="shrink-0 text-xl font-normal leading-none text-primary group-open:rotate-45">+</span></summary>
              <p className="px-4 pb-4 text-sm leading-relaxed text-text-secondary sm:px-5">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section id="contato" aria-labelledby="contact-title" className="mx-auto max-w-[1440px] scroll-mt-6 px-5 pb-12 sm:px-8 lg:px-[5%] lg:pb-16">
        <div className="flex flex-col gap-6 rounded-3xl bg-sidebar p-6 text-white sm:p-8 lg:flex-row lg:items-center lg:justify-between lg:p-10">
          <div className="max-w-xl">
            <h2 id="contact-title" className="text-balance text-2xl font-bold tracking-tight sm:text-4xl">Tecnologia que acompanha o ritmo do seu negócio.</h2>
            <p className="mt-3 leading-relaxed text-[color:var(--mf-silver)]">Converse com a equipe sobre uma demonstração para o seu estabelecimento.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {whatsapp && <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-lime px-5 text-sm font-bold text-sidebar hover:brightness-95"><WhatsAppIcon size={19}/> Falar no WhatsApp <ExternalLink size={15} aria-hidden="true" /></a>}
            <a href={demoUrl ?? contactEmail} target={demoUrl ? "_blank" : undefined} rel={demoUrl ? "noopener noreferrer" : undefined} className={`inline-flex min-h-12 items-center gap-2 rounded-full px-5 text-sm font-bold ${whatsapp ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-lime text-sidebar hover:brightness-95'}`}>{demoUrl ? <WhatsAppIcon size={19}/> : <Mail size={17} aria-hidden="true" />} Solicitar demonstração</a>
          </div>
        </div>
      </section>

      <footer className="border-t border-border bg-white text-text-secondary">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-5 px-5 py-7 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-[5%]">
          <Link href="/" aria-label="Menu Flow — página inicial" className="w-fit"><BrandLogo variant="wordmark" className="w-44 sm:w-52" /></Link>
          <nav aria-label="Links institucionais" className="flex flex-wrap gap-x-5 gap-y-3 text-sm font-medium">
            <Link href="/politica-de-privacidade" className="hover:underline">Privacidade</Link>
            <Link href="/termos-de-uso" className="hover:underline">Termos de uso</Link>
            <Link href="/exclusao-de-dados" className="hover:underline">Exclusão de dados</Link>
          </nav>
        </div>
      </footer>
      {demoUrl && <a href={demoUrl} target="_blank" rel="noopener noreferrer" aria-label="Solicitar demonstração pelo WhatsApp" className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-40 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full bg-[#128C7E] px-4 py-3 text-sm font-bold text-white shadow-lg ring-1 ring-white/30 hover:bg-[#075E54] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 sm:bottom-7 sm:right-7"><WhatsAppIcon size={28}/><span>Solicitar demonstração</span></a>}
      {!demoUrl && <a href="#contato" className="fixed bottom-5 right-4 z-40 rounded-full bg-primary px-4 py-3 text-sm font-bold text-white shadow-lg">Solicitar demonstração</a>}
    </main>
  );
}
