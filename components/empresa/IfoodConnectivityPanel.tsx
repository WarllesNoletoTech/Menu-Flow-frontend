'use client';
import { useEffect, useState } from 'react';
import { Panel, StatusBadge } from '../ui/dashboard';

type Request = <T>(path: string, init?: RequestInit) => Promise<T>;
type Result = {
  restaurantId: string; restaurantName: string; storeName: string | null; merchantId: string | null;
  enabled: boolean; configured: boolean; mode: string; checkedAt: string;
  oauth: string; access: string; error?: string; httpStatus?: number;
  operations: Array<{ operation: string; salesChannel: string; available: boolean; state: string }>;
  webhook: { available: boolean; lastEventAt: string | null; failures: Array<{ failedAt: string; attempts: number }> } | null;
};
const errors: Record<string, string> = {
  oauth_failed: 'Falha na autenticação. Confira as credenciais no servidor.',
  unauthorized: 'Token recusado pelo iFood.',
  forbidden: 'Acesso negado. Confira a autorização da loja e a permissão do módulo Merchant.',
  status_failed: 'Não foi possível consultar o status da loja.',
  invalid_status: 'O iFood retornou um status não reconhecido.',
};
const date = (value: string) => new Date(value).toLocaleString('pt-BR');

export function IfoodConnectivityPanel({ request, path, restaurantId }: { request: Request; path: string; restaurantId: string }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true); setResult(undefined); setError('');
    request<Result>(path, { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(22000)]) })
      .then(data => {
        if (controller.signal.aborted) return;
        if (data.restaurantId !== restaurantId) throw new Error('Vínculo divergente.');
        setResult(data);
      }).catch(() => { if (!controller.signal.aborted) setError('Não foi possível verificar a integração. Tente novamente.'); })
      .finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [request, path, restaurantId, attempt]);
  return <Panel title="iFood · Conectividade e homologação" actions={<button type="button" className="mf-button" disabled={busy}
    onClick={() => setAttempt(n => n + 1)}>{busy ? 'Consultando…' : 'Testar conexão'}</button>}>
    <div className="space-y-3 text-sm" aria-live="polite">
      {busy && <p>Consultando a integração…</p>}
      {error && <p role="alert" className="text-danger">{error}</p>}
      {result && <>
        <div><strong>{result.restaurantName}</strong>{result.storeName && <p>{result.storeName}</p>}
          {result.merchantId && <p className="break-all text-xs text-text-secondary">Merchant ID: {result.merchantId}</p>}</div>
        {!result.enabled && <p>PDV não habilitado para esta loja. Solicite a configuração à administração.</p>}
        {result.enabled && !result.configured && <p>PDV sem configuração completa no servidor.</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-background p-3">Autenticação API<br/><StatusBadge tone={result.oauth === 'obtained' ? 'success' : result.oauth === 'failed' ? 'danger' : 'neutral'}>
            {result.oauth === 'obtained' ? 'Token obtido' : result.oauth === 'failed' ? 'Falha' : 'Não verificada'}</StatusBadge></div>
          <div className="rounded-xl bg-background p-3">Acesso à loja pela API<br/><StatusBadge tone={result.access === 'verified' ? 'success' : result.access === 'denied' || result.access === 'failed' ? 'danger' : 'neutral'}>
            {result.access === 'verified' ? 'Verificado' : result.access === 'denied' ? 'Negado' : result.access === 'failed' ? 'Falha' : 'Não verificado'}</StatusBadge></div>
        </div>
        {result.error && <p role="alert" className="text-danger">{errors[result.error] || 'Diagnóstico incompleto.'}{result.httpStatus ? ' (HTTP ' + result.httpStatus + ')' : ''}</p>}
        <h3 className="font-bold">Status real da loja no iFood</h3>
        {result.operations.length ? <div className="grid gap-2 sm:grid-cols-2">{result.operations.map((op, i) =>
          <div className="rounded-xl border border-border p-3" key={i}>
            <p className="break-words">{op.operation} · {op.salesChannel}</p>
            <StatusBadge tone={op.available ? 'success' : 'warning'}>{op.available ? 'Disponível' : 'Indisponível'}</StatusBadge>
            <p className="text-xs text-text-secondary">Estado informado: {op.state}</p>
          </div>)}</div> : <p>Não foi possível confirmar o status operacional da loja.</p>}
        <p>Método configurado: <strong>{result.mode === 'webhook' ? 'Webhook' : result.mode === 'polling' ? 'Polling' : 'Inválido'}</strong></p>
        {result.mode === 'webhook' && <div className="space-y-1">
          <p>Último evento de pedido registrado: {result.webhook?.lastEventAt ? date(result.webhook.lastEventAt) : 'Sem evidência disponível'}</p>
          <p className="text-xs text-text-secondary">A ausência de eventos não comprova falha nem sucesso do webhook. Histórico limitado aos registros retidos da ligação atual.</p>
          {result.webhook?.available === false && <p>Histórico temporariamente indisponível.</p>}
          {result.webhook?.failures.map((f, i) => <p key={i} className="text-danger">Falha de processamento: {date(f.failedAt)} · {f.attempts} tentativas</p>)}
        </div>}
        <p className="text-xs text-text-secondary">Última consulta: {date(result.checkedAt)}. Diagnóstico somente leitura; não altera pedidos ou a operação da loja.</p>
      </>}
    </div>
  </Panel>;
}
