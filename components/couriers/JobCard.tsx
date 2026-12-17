import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  History,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Store,
} from 'lucide-react';
import { DeliveryActions } from './DeliveryActions';
import { useDashboard } from '../dashboard/DashboardContext';
import { Dialog, StatusBadge } from '../ui/dashboard';
import { Job, Mutation, Snapshot, errorText, money, origin, running, when } from './model';

const steps: Record<string, [string, string]> = {
  FREE: ['ACCEPT', 'Aceitar entrega'],
  ASSIGNED: ['PICKED', 'Confirmar retirada'],
  PICKED: ['OUT', 'Sair para entrega'],
  OUT: ['ARRIVED', 'Cheguei ao destino'],
  ARRIVED: ['DONE', 'Confirmar entrega'],
};
type Log = { details?: {message:string;previousName?:string;nextName?:string;localOnly?:boolean}; actor: string; action: string; at: string; from: string; to: string };
function MapLinks({ address, mapUrl }: { address: string; mapUrl?: string }) {
  const q = encodeURIComponent(address);
  return (
    <div className="flex flex-wrap gap-2">
      <a
        className="mf-button"
        target="_blank"
        rel="noreferrer"
        href={mapUrl || 'https://www.google.com/maps/search/?api=1&query=' + q}
      >
        <MapPin size={15} /> Maps
      </a>
      <a
        className="mf-button"
        target="_blank"
        rel="noreferrer"
        href={'https://www.waze.com/ul?q=' + q + '&navigate=yes'}
      >
        <Navigation size={15} /> Waze
      </a>
    </div>
  );
}
export function JobCard({
  j,
  data,
  driver,
  mutate,
  busy,
  refresh,
}: {
  j: Job;
  data: Snapshot;
  driver: boolean;
  mutate: Mutation;
  busy: boolean;
  refresh: () => void;
}) {
  const { request } = useDashboard();
  const [manual, price] = useState(''),
    [selected, choose] = useState(''),
    [code, enter] = useState(''),
    [issue, setIssue] = useState(''),
    [log, history] = useState<Log[]>(),
    [error, fail] = useState('');
  const path = '/couriers/jobs/' + j.id;
  const submit = (action: string, fields: object = {}) =>
    mutate(path, { action, version: j.version, ...fields },
      action === 'ISSUE' ? 'Problema informado à loja. O relato aparece em Pedidos e Entregadores.' : 'Entrega atualizada.');
  const d = j.destination,
    phone = d?.phone?.replace(/\D/g, '') || '',
    tel = phone.length < 12 ? '55' + phone : phone;
  const amount = manual ? { manual: Math.round(100 * Number(manual)) } : {};
  const logisticSteps:Record<number,[string,string]>={0:['LOGISTICS_ASSIGN','Confirmar atribuição no iFood'],
    1:['GOING_ORIGIN','Indo ao estabelecimento'],2:['AT_ORIGIN','Cheguei ao estabelecimento'],
    3:['PICKED','Retirei o pedido / sair para entrega'],4:['ARRIVED','Cheguei ao destino'],5:['DONE','Validar código de entrega']};
  const next = j.logistics&&j.stage!=='FREE'
    ? (!j.closed&&j.stage!=='WAITING'&&!j.logistics.pending&&(j.logistics.step!==5||j.logistics.codeRequested)?logisticSteps[j.logistics.step]:undefined)
    :steps[j.stage];
  const needsCode = j.stage === 'ARRIVED' && (j.logistics?j.logistics.codeRequested:j.code);
  const [clock,setClock]=useState(()=>Date.now());
  const retryAt=j.logistics?.retryAt?Date.parse(j.logistics.retryAt):0;
  useEffect(()=>{
    setClock(Date.now());
    if(!Number.isFinite(retryAt)||retryAt<=Date.now())return;
    const timer=window.setInterval(()=>{
      const now=Date.now();setClock(now);
      if(now>=retryAt)window.clearInterval(timer);
    },1000);
    return ()=>window.clearInterval(timer);
  },[retryAt]);
  const remaining=Number.isFinite(retryAt)?Math.max(0,Math.ceil((retryAt-clock)/1000)):0;
  const retryBlocked=remaining>0;
  const wrongCode=!!(driver&&needsCode&&j.error?.startsWith('Código de entrega incorreto.'));
  const codeErrorId='delivery-code-error-'+j.id;
  const candidates = data.people.filter((p) => p.active && p.available && p.count < p.limit && p.id !== j.driver);
  const closed = !!j.closed;
  const showIssue=driver||!j.handover;
  return (
    <article className="mf-card mf-job-card min-w-0 space-y-3 break-words p-4 text-sm">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <strong className="text-lg">#{j.number}</strong>
        <StatusBadge
          tone={j.stage === 'CANCELLED' ? 'danger' : j.stage === 'DONE' || j.stage === 'FREE' ? 'success' : 'info'}
        >
          {j.label}
        </StatusBadge>
      </header>
      <p className="text-xs font-semibold text-text-secondary">
        {origin[j.source] || j.source} · {when(j.closed || j.ready)}{j.test?' · Ambiente isolado':''}
      </p>
      <div className="flex items-start gap-2">
        <Store size={17} className="mt-0.5 shrink-0" />
        <div>
          <strong>{data.store}</strong>
          {data.pickup&&<p>{data.pickup}</p>}
          {driver&&!closed&&!j.test&&data.storePhone&&/^\d{10,13}$/.test(data.storePhone)&&
            <a className="inline-flex min-h-11 items-center gap-2 font-semibold underline" href={'tel:+'+(data.storePhone.length<12?'55':'')+data.storePhone}><Phone size={15}/> Ligar para a loja</a>}
        </div>
      </div>
      {driver && !closed && !j.test && ['FREE', 'ASSIGNED'].includes(j.stage) && data.pickup && (
        <MapLinks address={data.pickup} />
      )}
      <div className="mf-job-destination rounded-xl bg-background p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
          <span>{j.neighborhood || 'Destino'}</span>
          <span className="text-success">{j.test?'Teste · sem repasse':(j.price == null ? 'A definir' : money(j.price))+' por entrega'}</span>
        </div>
        {!driver && (
          <p>
            Taxa do cliente · {money(j.fee)} {j.driverName && ' · ' + j.driverName}
          </p>
        )}
        {d && (
          <div className="mt-2 space-y-2">
            <p>{d.address}</p>
            {d.notes && <p>{d.notes}</p>}
            <p className="font-semibold">
              {(
                { PIX: 'Pix', CASH: 'Dinheiro', CREDIT_CARD: 'Crédito', DEBIT_CARD: 'Débito' } as Record<
                  string,
                  string
                >
              )[d.payment] || d.payment}{' '}
              · {d.collect == null ? 'Conferir pagamento' : d.collect ? 'Cobrar ' + money(d.collect) : 'Pago'}
              {d.change ? ' · Troco para ' + money(d.change) : ''}
            </p>
            {!j.test&&<MapLinks address={d.address} mapUrl={d.mapUrl} />}
            {phone && !j.test && (
              <div className="flex flex-wrap gap-2">
                <a className="mf-button" href={'tel:+' + tel}>
                  <Phone size={15} /> Ligar
                </a>
                <a className="mf-button" href={'https://wa.me/' + tel} target="_blank" rel="noreferrer">
                  <MessageCircle size={15} /> WhatsApp
                </a>
              </div>
            )}
          </div>
        )}
      </div>
      {!driver && j.handover && (j.driver || j.issue) && <DeliveryActions job={j.handover} refresh={refresh} disabled={busy}/>}
      {(j.late || (showIssue && j.issue) || (j.error&&!wrongCode)) && (
        <div className="rounded-lg bg-warning/10 p-2">
          <AlertTriangle className="inline" size={16} /> {j.late ? 'Atraso • ' : ''}
          {showIssue && j.issue && <span className="[overflow-wrap:anywhere]">Problema informado{j.issueAt?' em '+when(j.issueAt):''} · {j.issue}</span>} {!wrongCode&&j.error}
        </div>
      )}
      {j.logistics?.pending&& !closed&&<p role="status" className="text-text-secondary">{j.logistics.pending==='verifyDeliveryCode'?'Confirmando a entrega no iFood. Não é necessário reenviar o código.':'Aguardando confirmação oficial do iFood.'}</p>}
      {j.logistics?.step===5&&!j.logistics.codeRequested&&!closed&&<p role="status">Aguardando código solicitado ou conclusão oficial do iFood.</p>}
      {j.logistics?.verified&&!closed&&<p role="status" className="text-success">Código verificado. Aguardando conclusão do iFood.</p>}
      {driver && next && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(next[0], needsCode ? { code } : {});
          }}
          className="space-y-2"
        >
          {needsCode && (
            <label>
              Código do cliente
              <input
                className={wrongCode?'field border-danger':'field'}
                aria-invalid={wrongCode}
                aria-describedby={wrongCode?codeErrorId:undefined}
                required
                autoComplete="off"
                inputMode="numeric"
                pattern={j.logistics?'[0-9]{1,10}':'[0-9]{6}'}
                maxLength={j.logistics?10:6}
                value={code}
                onChange={(e) => enter(e.target.value)}
              />
              {wrongCode&&<span id={codeErrorId} role="alert" className="mt-2 block rounded-lg bg-danger/10 p-2 font-semibold text-danger">
                <AlertTriangle className="mr-1 inline" size={16}/> Código incorreto! Confira com o cliente e tente novamente.
              </span>}
            </label>
          )}
          <button disabled={busy || !!j.logistics?.pending || retryBlocked || (!j.logistics&&!!j.error)} className="mf-button mf-button--primary min-h-12 w-full">
            {busy?'Aguarde…':retryBlocked?'Tente novamente em '+remaining+'s':next[1]} <ChevronRight size={18} />
          </button>
        </form>
      )}
      {driver && running.includes(j.stage) && (
        <details>
          <summary className="cursor-pointer font-semibold">Informar problema</summary>
          <p className="mt-2 text-xs">A loja verá o relato em Pedidos e Entregadores. Não inclua o código de entrega.</p>
          <textarea
            className="field"
            aria-label="Descreva o problema"
            maxLength={300}
            value={issue}
            onChange={(e) => setIssue(e.target.value)}
          />
          <button
            className="mf-button"
            disabled={busy || !issue.trim()}
            onClick={() => void submit('ISSUE', { message: issue.trim() })}
          >
            Avisar loja
          </button>
        </details>
      )}
      {!driver && (
        <>
          {j.stage==='WAITING'&&j.readyConfirmed===false&&<p>Aguardando confirmação de pedido pronto</p>}
          {j.readyConfirmed!==false && ['WAITING', 'FREE'].includes(j.stage) && data.config?.enabled && !j.driver && (
            <div className="space-y-2">
              <label>
                Repasse manual (R$, se aplicável)
                <input
                  className="field"
                  type="number"
                  min="0"
                  step="0.01"
                  value={manual}
                  onChange={(e) => price(e.target.value)}
                />
              </label>
              <select
                className="field"
                aria-label="Entregador"
                value={selected}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">
                  {candidates.length ? 'Selecione um entregador' : 'Nenhum entregador disponível'}
                </option>
                {candidates.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.plate || p.id.slice(-6)} · {p.count}/{p.limit}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-2">
                {j.stage === 'WAITING' && (
                  <button
                    className="mf-button mf-button--primary"
                    disabled={busy}
                    onClick={() => void submit('RELEASE', amount)}
                  >
                    Liberar
                  </button>
                )}
                <button
                  className="mf-button"
                  disabled={busy || !selected}
                  onClick={() => void submit('ASSIGN', { driver: selected, ...amount })}
                >
                  Atribuir
                </button>
              </div>
            </div>
          )}
          {j.error && j.source === 'IFOOD' && !j.logistics && (
            <button
              className="mf-button"
              disabled={busy}
              onClick={() => {
                if (confirm('Confirme no Gestor que o despacho não foi recebido. Reenviar agora?'))
                  void mutate(path + '/dispatch', {});
              }}
            >
              Reenviar despacho
            </button>
          )}
          <button
            className="mf-button"
            onClick={() =>
              void request<Log[]>(path + '/history')
                .then(history)
                .catch((e) => fail(errorText(e)))
            }
          >
            <History size={16} /> Histórico
          </button>
          {error && <p role="alert">{error}</p>}
          {log && (
            <Dialog title={'Histórico • #' + j.number} onClose={() => history(undefined)}>
              <ol className="divide-y divide-border">
                {log.map((e, i) => (
                  <li key={i} className="py-3">
                    <b>
                      {when(e.at)} · {({REASSIGN:'Troca de motoboy',REPLACED:'Motoboy anterior liberado',ISSUE:'Problema informado',RESOLVE_ISSUE:'Problema resolvido'} as Record<string,string>)[e.action] || e.action}
                    </b>
                    {e.details?.previousName && <p>{e.details.previousName} → {e.details.nextName}</p>}
                    {e.details?.message && <p className="[overflow-wrap:anywhere]">{e.details.message}</p>}
                    {e.details?.localOnly && <p>Troca interna no Menu Flow · vínculo no iFood preservado</p>}
                    {e.from !== e.to && <p>{e.from} → {e.to}</p>}
                    <small>{data.people.find((p) => p.id === e.actor)?.name || e.actor}</small>
                  </li>
                ))}
              </ol>
            </Dialog>
          )}
        </>
      )}
    </article>
  );
}
