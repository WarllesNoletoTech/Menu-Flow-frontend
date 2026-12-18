'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { BackgroundRefresh } from '../../lib/background-refresh';
import { withRequestDeadline } from '../../lib/request-deadline';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Bike,
  CheckCheck,
  Clock,
  Coins,
  Download,
  House,
  LogOut,
  MapPinned,
  PackageCheck,
  RefreshCw,
  UserRound,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../AuthProvider';
import { BrandLogo } from '../BrandLogo';
import { useDashboard } from '../dashboard/DashboardContext';
import { ChartCard } from '../ui/charts';
import { useEntranceMotion } from '../ui/useEntranceMotion';
import { EmptyState, ErrorState, LoadingState, MetricCard, PageHeader, Panel, StatusBadge } from '../ui/dashboard';
import { useOrderSocket } from '../../lib/order-socket';
import { getSession } from '../../lib/auth';
import { apiUrl } from '../../lib/api';
import {
  getNotificationPreferences,
  subscribeCurrentDevice,
  updateNotificationPreferences,
} from '../../lib/notifications';
const Logistics=dynamic(()=>import('./Logistics').then(m=>m.Logistics));
import { IfoodLogisticsTrial } from './IfoodLogisticsTrial';
import { JobCard } from './JobCard';
const FinancePanel=dynamic(()=>import('./FinancePanel').then(m=>m.FinancePanel));
const Manual=dynamic(()=>import('./Manual').then(m=>m.Manual));
import { methods } from './ProfileFields';
import { Mutation, Snapshot, errorText, money, when, running, modes, Person } from './model';

const shopTabs = [
  'Visão geral',
  'Aguardando liberação',
  'Entregas livres',
  'Entregas em andamento',
  'Entregas concluídas',
  'Entregas canceladas',
  'Gerenciar entregadores',
  'Financeiro',
  'Relatórios',
  'Configurações',
];
const shopTabKeys = ['operacao','liberar','livres','andamento','concluidas','canceladas','equipe','financeiro','relatorios','configuracoes'] as const;
const mobileTabs = [
  'Início',
  'Entregas livres',
  'Minhas entregas',
  'Histórico',
  'Meus ganhos',
  'Notificações',
  'Meu perfil',
];
const icons = [House, MapPinned, Bike, Clock, Wallet, Bell, UserRound];
function capacity(p: Person) {
  return p.active && p.available && p.count < p.limit;
}
function PersonCard({ p }: { p: Person }) {
  return (
    <div className="flex min-w-0 items-start gap-3 py-4 text-sm">
      {p.photo ? (
        <img src={p.photo} referrerPolicy="no-referrer" alt="" className="size-12 rounded-full object-cover" />
      ) : (
        <span className="mf-icon-box">
          <UserRound size={18} />
        </span>
      )}
      <div className="min-w-0 break-words">
        <h3 className="font-bold">{p.name}</h3>
        <p>
          {[p.vehicle, p.plate].filter(Boolean).join(' · ')} · {p.count}/{p.limit} entregas
        </p>
        <p>{methods[p.pay]}</p>
        {[p.email, p.phone, p.whatsapp && 'WhatsApp ' + p.whatsapp, p.pix && 'Pix ' + p.pix].map(
          (t, i) => t && <p key={i}>{t}</p>,
        )}
        <StatusBadge tone={capacity(p) ? 'success' : 'neutral'}>
          {!p.active ? 'Inativo' : capacity(p) ? 'Disponível' : p.count ? 'Em entrega' : 'Indisponível'}
        </StatusBadge>
      </div>
    </div>
  );
}
export function Workspace({ driver = false }: { driver?: boolean }) {
  const { request } = useDashboard(),
    { user, logout } = useAuth();
  const tabs = driver ? mobileTabs : shopTabs;
  const shopGroups = [{title:'Operação', indexes:[0,1,2,3]},{title:'Histórico', indexes:[4,5]},{title:'Gestão', indexes:[6,7,8,9]}];
  const query = useSearchParams();
  const [index, setIndex] = useState(0),
    [data, set] = useState<Snapshot>(),
    [pending,lock]=useState<Set<string>>(new Set()),
    [error, fail] = useState(''),
    [notice, ok] = useState('');
  const driverHeader = useRef<HTMLElement>(null);
  useEntranceMotion(driverHeader, driver && data ? index : -1);
  const [filter, apply] = useState(''),
    [page, go] = useState(1),
    [stale, warn] = useState('');
  const historyFilter = !driver && [4, 5].includes(index) ? '&stage=' + (index === 4 ? 'DONE' : 'CANCELLED') : '';
  const [offline,setOffline]=useState(false);
  const inProgress=useRef(new Set<string>());
  const queue=useRef(new BackgroundRefresh());
  const view=driver?['active','active','active','history','earnings','alerts','profile'][index]:'';
  const scope='/couriers?page='+page+'&'+filter+historyFilter+(view?'&view='+view:'');
  const [loaded,setLoaded]=useState('');
  const load=useCallback((fresh=false)=>{
    if(!navigator.onLine){setOffline(true);return Promise.resolve()}
    return queue.current.run(scope,async ({signal,isCurrent})=>{
      try{
        const result=await withRequestDeadline(s=>request<Snapshot>(scope,{signal:s}),signal);
        if(isCurrent()){set(result);setLoaded(scope);warn('')}
      }catch(e){if(isCurrent())warn(errorText(e))}
    },fresh);
  },[request,scope]);
  const latest=useRef(load);
  useEffect(()=>{latest.current=load},[load]);
  const timer=useRef<number|undefined>(undefined);
  const schedule=useCallback(()=>{
    if(document.hidden||timer.current!==undefined)return;
    timer.current=window.setTimeout(()=>{timer.current=undefined;void load(true)},180);
  },[load]);
  const tab = (next: number) => {
    setIndex(next);
    if (!driver) {
      const url = new URL(window.location.href);
      if (next === 0) url.searchParams.delete('aba');
      else url.searchParams.set('aba', shopTabKeys[next]);
      window.history.replaceState(null, '', url);
    }
  };
  useEffect(() => {
    const shortcut = query.get('aba');
    const shortcuts: Record<string, number> = driver ? { livres: 1, minhas: 2, ganhos: 4 } : Object.fromEntries(shopTabKeys.map((key, index) => [key, index]));
    if (shortcut && Object.prototype.hasOwnProperty.call(shortcuts, shortcut)) {
      setIndex(shortcuts[shortcut]); go(1);
    } else if (!driver) { setIndex(0); go(1); }
  }, [driver, query]);
  useEffect(()=>{
    warn('');
    void load();
    const refresh=()=>{if(!document.hidden)void load()};
    const down=()=>{setOffline(true);queue.current.cancel()};
    const up=()=>{setOffline(false);void load(true)};
    const interval=setInterval(refresh,view==='active'||!driver?25000:60000);
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('online',up);window.addEventListener('offline',down);
    return ()=>{
      queue.current.cancel();clearTimeout(timer.current);timer.current=undefined;
      clearInterval(interval);document.removeEventListener('visibilitychange',refresh);
      window.removeEventListener('online',up);window.removeEventListener('offline',down);
    };
  },[load,view,driver]);
  useOrderSocket(schedule,'STAFF',schedule);
  const mutate:Mutation=async (path,body,success='Solicitação registrada.',method='POST')=>{
    if(!navigator.onLine){setOffline(true);return}
    if(inProgress.current.has(path))return;
    inProgress.current.add(path);lock(new Set(inProgress.current));fail('');ok('');
    try{
      await withRequestDeadline(signal=>request(path,{method,signal,body:JSON.stringify(body)}),undefined,35000);
      ok(success);
    }catch(e){
      const text=errorText(e);
      if(!text.startsWith('Código de entrega incorreto.'))fail(text);
    }finally{
      clearTimeout(timer.current);timer.current=undefined;
      await latest.current(true);
      inProgress.current.delete(path);lock(new Set(inProgress.current));
    }
  };
  async function push() {
    try {
      const prefs = await getNotificationPreferences();
      if (!prefs.pushAvailable) throw new Error('OneSignal indisponível no servidor.');
      await subscribeCurrentDevice(prefs);
      await updateNotificationPreferences({ enabled: true, orderStatus: true });
      ok('Notificações ativadas.');
    } catch (e) {
      fail(errorText(e));
    }
  }
  async function report() {
    if (!data) return;
    const q = new URLSearchParams(filter);
    q.set('start', data.start);
    q.set('end', data.end);
    try {
      const response = await fetch(apiUrl('/couriers/report?' + q), {
        cache: 'no-store',
        headers: { Authorization: 'Bearer ' + getSession()?.accessToken },
      });
      if (!response.ok) throw new Error('Não foi possível exportar. Verifique o período e sua sessão.');
      const url = URL.createObjectURL(await response.blob()),
        link = document.createElement('a');
      link.href = url;
      link.download = 'entregas-' + data.start + '-' + data.end + '.pdf';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (e) {
      fail(errorText(e));
    }
  }
  if (!data)
    return stale||offline ? <ErrorState description={offline?'Sem conexão. Seus dados serão atualizados ao reconectar.':stale} retry={()=>void load()} /> : <LoadingState label="Carregando entregas" />;
  const { jobs, people, gains, stats, config } = data;
  const free = jobs.filter((j) => j.stage === 'FREE'),
    waiting = jobs.filter((j) => j.stage === 'WAITING'),
    moving = jobs.filter((j) => running.includes(j.stage));
  const overview = index === 0,
    finance = driver ? index === 4 : [7, 8].includes(index);
  const history = driver ? index === 3 : [4, 5].includes(index);
  const rows = driver
    ? [moving, free, moving, jobs.filter((j) => j.closed)][index]
    : [
        undefined,
        waiting,
        free,
        moving,
        jobs.filter((j) => j.stage === 'DONE'),
        jobs.filter((j) => j.stage === 'CANCELLED'),
      ][index];
  const fees = stats?.fees ?? 0,
    amount = gains?.amount ?? 0;
  const metrics = [
    ['Cadastrados', people.length, Users],
    ['Disponíveis', people.filter(capacity).length, UserRound],
    ['Em entrega', people.filter((p) => p.count).length, Bike],
    ['Aguardando entregador', waiting.length + free.length, Clock],
    ['Realizadas hoje', data.daily, PackageCheck],
    ['Tempo médio', stats?.minutes != null ? Math.round(stats.minutes) + ' min' : '—', Clock],
    ['Taxas de entrega', money(fees), Coins],
    ['Repasses', money(amount), Wallet],
    ['Saldo líquido', money(fees - amount), CheckCheck],
  ] as const;
  const pagination = (history || (driver&&finance)) && (data.hasMore || page > 1) && (
    <div className="flex items-center justify-center gap-3">
      <button className="mf-button" disabled={page === 1} onClick={() => go(page - 1)}>
        Anterior
      </button>
      Pág. {page}
      <button className="mf-button" disabled={!data.hasMore} onClick={() => go(page + 1)}>
        Próxima
      </button>
    </div>
  );
  const status = (
    <button
      disabled={offline||pending.has('/couriers/availability')}
      role="switch"
      aria-checked={!!data.available}
      className={
        'mf-button min-h-11 shrink-0 whitespace-nowrap ' +
        (data.available ? 'bg-accent text-ink' : 'bg-surface text-text-primary')
      }
      onClick={() =>
        void mutate(
          '/couriers/availability',
          { available: !data.available },
          data.available ? 'Você não receberá novas ofertas.' : 'Você pode receber ofertas.',
          'PATCH',
        )
      }
    >
      <span className={'size-2 rounded-full ' + (data.available ? 'bg-success' : 'bg-stone-400')} />
      {data.available ? 'Disponível' : 'Indisponível'}
    </button>
  );
  return (
    <section
      className={
        driver
          ? 'mf-courier-shell mx-auto min-h-screen max-w-xl space-y-4 bg-background px-4 pb-28 pt-4 text-text-primary'
          : 'space-y-5'
      }
    >
      {driver ? (
        <header ref={driverHeader} className="mf-courier-header space-y-4 rounded-3xl bg-sidebar p-4 text-white sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <BrandLogo variant="wordmark" tone="dark" className="w-28" />
            <div className="flex items-center">
              <button className="p-3" aria-label="Atualizar" onClick={()=>void load(true)}>
                <RefreshCw size={18} />
              </button>
              <button className="p-3" aria-label="Notificações" onClick={() => {go(1);tab(5)}}>
                <Bell size={20} />
              </button>
              <button className="p-3" aria-label="Meu perfil" onClick={() => {go(1);tab(6)}}>
                <UserRound size={20} />
              </button>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 break-words">
              <h1 className="font-heading text-xl font-bold">
                {overview ? 'Olá, ' + user?.name.split(' ')[0] : tabs[index]}
              </h1>
              <p className="text-sm text-slate-300">{data.store}</p>
            </div>
            {status}
          </div>
        </header>
      ) : (
        <PageHeader
          title="Central de entregas"
          description={config ? config.automatic?'Direcionamento automático por pedido':modes[config.legacy ? 'LEGACY' : config.mode] : data.store}
          actions={<Manual />}
        />
      )}
      {driver && (index === 0 || index === 2) && <IfoodLogisticsTrial request={request} driver/>}
      {!driver && <section className="mf-panel mf-delivery-navigation p-3 sm:p-4">
        <nav aria-label="Áreas da central de entregas" className="grid grid-cols-3 gap-1 rounded-xl bg-background p-1">
          {shopGroups.map(group => {
            const selected = group.indexes.includes(index);
            return <button type="button" key={group.title} aria-pressed={selected} className={`mf-delivery-group min-h-11 rounded-lg px-2 py-2 text-xs font-semibold sm:text-sm ${selected ? 'bg-surface text-text-primary shadow-sm' : 'text-text-secondary hover:text-text-primary'}`} onClick={() => { if (!selected) { tab(group.indexes[0]); go(1); ok(''); fail(''); } }}>{group.title}</button>;
          })}
        </nav>
        <nav aria-label="Central de entregas" className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {shopGroups.find(group => group.indexes.includes(index))?.indexes.map(i => <button type="button" key={i} aria-current={index === i ? 'page' : undefined} className={'mf-button min-h-11 min-w-0 justify-center text-center text-xs ' + (index === i ? 'mf-button--primary' : '')} onClick={() => {tab(i);go(1);ok('');fail('');window.scrollTo(0,0);}}>
            {['Visão geral','A liberar','Livres','Em andamento','Concluídas','Canceladas','Equipe','Financeiro','Relatórios','Configurações'][i]}
            {loaded===scope && [1,2,3].includes(i) && <span className="rounded-full bg-background px-2 text-text-primary">{[0,waiting.length,free.length,moving.length][i]}</span>}
          </button>)}
        </nav>
      </section>}
      {driver && <nav
        aria-label="Seções de entrega"
        className={
          driver
            ? 'mf-courier-nav fixed inset-x-0 bottom-0 z-20 mx-auto grid max-w-xl grid-cols-5 border-t border-border bg-surface px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 shadow-soft'
            : 'flex flex-wrap gap-2'
        }
      >
        {tabs.slice(0, driver ? 5 : tabs.length).map((label, i) => {
          const Icon = icons[i];
          return (
            <button
              key={label}
              aria-current={index === i ? 'page' : undefined}
              aria-label={label}
              onClick={() => {
                tab(i);
                go(1);
                ok('');
                fail('');
                window.scrollTo(0, 0);
              }}
              className={
                driver
                  ? 'flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl text-xs font-bold ' +
                    (index === i ? 'bg-sidebar text-white' : 'text-text-secondary')
                  : 'mf-button ' + (index === i ? 'mf-button--primary' : '')
              }
            >
              {driver ? (
                <>
                  <Icon size={20} />
                  {['Início', 'Livres', 'Minhas', 'Histórico', 'Ganhos'][i]}
                </>
              ) : (
                label
              )}
            </button>
          );
        })}
      </nav>}
      {offline&&<p role="alert" className="rounded-xl bg-warning/10 p-3 font-semibold">Sem conexão. Mostrando os últimos dados recebidos. Aguarde a reconexão.</p>}
      {loaded!==scope&&!offline&&!stale&&<p role="status">Atualizando…</p>}
      {(error || stale) && (
        <ErrorState
          description={error || stale}
          retry={() => {
            fail('');
            void load();
          }}
        />
      )}
      {notice && (
        <p role="status" className="rounded-xl bg-success/10 p-3 text-sm text-success">
          {notice}
        </p>
      )}
      {(history || (driver&&finance) || (!driver && overview)) && (
        <form
          className="flex flex-wrap items-end gap-3 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const params = new URLSearchParams();
            f.forEach((v, k) => {
              if (v) params.set(k, String(v));
            });
            go(1);
            apply(params.toString());
          }}
        >
          <label className="min-w-0 flex-1">
            De
            <input className="field min-w-0" type="date" required name="start" defaultValue={data.start} />
          </label>
          <label className="min-w-0 flex-1">
            Até
            <input className="field min-w-0" type="date" required name="end" defaultValue={data.end} />
          </label>
          {!driver && (
            <label>
              Entregador
              <select
                className="field"
                name="driver"
                defaultValue={new URLSearchParams(filter).get('driver') || ''}
              >
                <option value="">Todos</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button className="mf-button">Filtrar</button>
        </form>
      )}
      {overview && driver && loaded===scope && (
        <>
          <div className="grid grid-cols-2 gap-3">
            {[
              ['Entregas livres', free.length],
              ['Em andamento', moving.length],
              ['Entregues hoje', data.daily],
              ['Ganhos hoje', money(gains?.day)],
            ].map(([label, n], i) => (
              <button key={label} onClick={() => tab(i + 1)} className="mf-card p-4 text-left">
                <span className="text-xs font-semibold text-text-secondary">{label}</span>
                <strong className="mf-metric-value mt-1 block text-xl font-extrabold tabular-nums">{n}</strong>
              </button>
            ))}
          </div>
          {free.length > 0 && (
            <button onClick={() => tab(1)} className="mf-button mf-button--primary w-full">
              Ver entregas livres
            </button>
          )}
          <h2 className="font-heading text-lg font-bold">Minhas entregas</h2>
        </>
      )}
      {overview && !driver && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {metrics.map(([label, value, Icon]) => (
              <MetricCard key={label} label={label} value={value} icon={<Icon size={18} />} />
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {[[1,'Liberar pedidos',waiting.length],[2,'Entregas livres',free.length],[3,'Acompanhar entregas',moving.length]].map(([i,label,count]) => <button key={i} type="button" className="mf-card flex items-center justify-between gap-2 p-4 text-left" onClick={() => {tab(Number(i));go(1);ok('');fail('');}}><strong>{label}</strong><span className="text-xl font-bold tabular-nums">{count}</span></button>)}
          </div>
          <ChartCard
            title="Fila de entregas"
            data={[
              { label: 'A liberar', value: waiting.length },
              { label: 'Livres', value: free.length },
              { label: 'Em andamento', value: moving.length },
            ]}
          />
        </>
      )}
      {rows && loaded===scope &&
        (rows.length ? (
          <div className={'grid items-start gap-3 ' + (driver ? '' : 'lg:grid-cols-2 2xl:grid-cols-3')}>
            {rows.map((j) => (
              <JobCard
                key={j.id + '-' + j.version}
                j={j}
                data={data}
                driver={driver}
                busy={offline||loaded!==scope||pending.has('/couriers/jobs/'+j.id)}
                refresh={()=>void load(true)}
                mutate={mutate}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            title={
              driver && index === 1 && !data.available
                ? 'Fique disponível para ver ofertas'
                : 'Nenhuma entrega nesta seção'
            }
          />
        ))}
      {!driver && index === 6 && (
        <Panel
          title="Equipe"
          actions={
            <Link className="mf-button" href="/empresa/funcionarios">
              Cadastrar ou editar
            </Link>
          }
        >
          {people.length ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{people.map((p) => <div key={p.id} className="rounded-xl border border-border px-3"><PersonCard p={p}/></div>)}</div>
          ) : (
            <EmptyState title="Cadastre um funcionário como Motoboy / Entregador" />
          )}
        </Panel>
      )}
      {!driver && index === 9 && <Logistics />}
      {!driver&&finance&&<FinancePanel key={'finance-'+index} initial={{start:data.start,end:data.end}} reportOnly={index===8}/>}
      {driver&&finance && loaded===scope && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {Object.entries({
              Hoje: gains?.day,
              'Nesta semana': gains?.week,
              'Neste mês': gains?.month,
              'No período': amount,
              Pendente: gains?.pending,
              Pago: gains?.paid,
            }).map(([label, value]) => (
              <MetricCard key={label} label={label} value={money(value)} icon={<Wallet size={16} />} />
            ))}
          </div>
          <Panel
            title="Histórico de repasses"
            actions={
              <button className="mf-button" onClick={report}>
                <Download size={16} /> PDF
              </button>
            }
          >
            {data.entries.length === 0 && <EmptyState title="Sem lançamentos neste período" />}
            {data.entries.map((e) => (
              <div
                className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-4 text-sm"
                key={e._id}
              >
                <div>
                  <strong>
                    {e.type === 'DAILY' ? 'Diária' : '#' + e.number} · {money(e.amount)}
                  </strong>
                  <p>
                    {e.name} · {when(e.at)}
                  </p>
                </div>
                {e.paidAt ? (
                  <StatusBadge tone="success">Pago em {when(e.paidAt)}</StatusBadge>
                ) : (
                  <StatusBadge>Pendente</StatusBadge>
                )}
              </div>
            ))}
          </Panel>
        </>
      )}
      {loaded===scope&&pagination}
      {(driver ? index === 5 : overview) && (
        <Panel
          title="Notificações"
          actions={
            driver ? (
              <button className="mf-button" onClick={push}>
                Ativar neste dispositivo
              </button>
            ) : undefined
          }
        >
          {!data.alerts.length && <EmptyState title="Nenhuma notificação" />}
          {data.alerts.map((a, i) => (
            <div key={i} className="border-b border-border py-3 text-sm">
              <strong>{a.text}</strong>
              <p>{when(a.at)}</p>
            </div>
          ))}
        </Panel>
      )}
      {driver && index === 6 && (
        <Panel title="Meu perfil">
          {people.map((p) => (
            <PersonCard key={p.id} p={p} />
          ))}
          <button className="mf-button" onClick={logout}>
            <LogOut size={16} /> Sair da conta
          </button>
        </Panel>
      )}
    </section>
  );
}
