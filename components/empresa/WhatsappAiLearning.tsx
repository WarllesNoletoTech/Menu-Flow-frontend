'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Panel } from '../ui/dashboard';
import { RequestSequencer } from '../../lib/request-sequencer';
import {
  learningDecisionPayload, replaceLearningCandidate,
  type LearningCandidate, type LearningDecision, type LearningDraft,
  type LearningOverview, type LearningPreview, type LearningStatus,
} from '../../lib/whatsapp-learning';

type Requester = <T>(path: string, init?: RequestInit) => Promise<T>;
type RequestContext = { request: Requester; path: string; controller: AbortController };
type AnalysisResult = { processed: number; created: number; skipped: number; busy: boolean };
const statusLabels: Record<LearningStatus, string> = {
  pending: 'Em revisão', approved: 'Aprovado para testes', rejected: 'Descartado',
};
const dateFormat = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo',
});
function formatDate(value: string | null) {
  if (!value) return 'Ainda não realizada';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Data indisponível' : dateFormat.format(date);
}
function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Não foi possível concluir esta ação. Tente novamente.';
}

export default function WhatsappAiLearning({ request, basePath = '/whatsapp/ai-learning' }: {
  request: Requester; basePath?: string;
}) {
  const [snapshot, setData] = useState<LearningOverview>();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState<LearningStatus>('pending');
  const [drafts, setDrafts] = useState<Record<string, LearningDraft>>({});
  const [question, setQuestion] = useState('');
  const [preview, setPreview] = useState<LearningPreview>();
  const context = useRef<RequestContext | null>(null);
  const actionLock = useRef(false);
  const reads = useRef(new RequestSequencer());
  const isCurrent = useCallback((candidate: RequestContext) => context.current === candidate && !candidate.controller.signal.aborted, []);
  const load = useCallback(async (scope: RequestContext) => {
    const sequence = reads.current.begin();
    if (isCurrent(scope)) setLoading(true);
    try {
      const result = await scope.request<LearningOverview>(scope.path, { cache: 'no-store', signal: scope.controller.signal });
      if (isCurrent(scope) && reads.current.isCurrent(sequence)) {
        setData(result);
        setPreview(undefined);
      }
    } finally {
      if (isCurrent(scope) && reads.current.isCurrent(sequence)) setLoading(false);
    }
  }, [isCurrent]);

  useEffect(() => {
    const scope: RequestContext = { request, path: basePath, controller: new AbortController() };
    context.current = scope;
    actionLock.current = false;
    setData(undefined); setBusy(''); setError(''); setNotice(''); setFilter('pending');
    setDrafts({}); setQuestion(''); setPreview(undefined);
    void load(scope).catch(cause => { if (isCurrent(scope)) setError(errorMessage(cause)); });
    return () => {
      scope.controller.abort();
      reads.current.invalidate();
      if (context.current === scope) context.current = null;
    };
  }, [request, basePath, isCurrent, load]);

  function begin(action: string) {
    const scope = context.current;
    if (!scope || scope.path !== basePath || scope.request !== request || actionLock.current) return;
    actionLock.current = true;
    reads.current.invalidate();
    setBusy(action); setError(''); setNotice('');
    return scope;
  }
  function finish(scope: RequestContext) {
    if (isCurrent(scope)) { actionLock.current = false; setBusy(''); setLoading(false); }
  }
  async function refresh() {
    const scope = begin('refresh'); if (!scope) return;
    try { await load(scope); }
    catch (cause) { if (isCurrent(scope)) setError(errorMessage(cause)); }
    finally { finish(scope); }
  }
  async function analyze() {
    const scope = begin('analyze'); if (!scope) return;
    try {
      const result = await scope.request<AnalysisResult>(`${scope.path}/analyze`, {
        method: 'POST', body: JSON.stringify({}), signal: scope.controller.signal,
      });
      if (!isCurrent(scope)) return;
      setNotice(result.busy ? 'Uma análise já está em andamento. Atualize a lista em instantes.' :
        `Análise concluída: ${result.processed} registros examinados e ${result.created} novas sugestões.`);
      await load(scope);
    } catch (cause) { if (isCurrent(scope)) setError(errorMessage(cause)); }
    finally { finish(scope); }
  }
  function edit(candidate: LearningCandidate) {
    setDrafts(previous => ({ ...previous, [candidate.id]: {
      revision: candidate.revision, question: candidate.question, answer: candidate.answer,
    } }));
  }
  function discardDraft(id: string) {
    setDrafts(previous => { const next = { ...previous }; delete next[id]; return next; });
  }
  async function decide(candidate: LearningCandidate, decision: LearningDecision) {
    let payload: ReturnType<typeof learningDecisionPayload>;
    try { payload = learningDecisionPayload(candidate, drafts[candidate.id], decision); }
    catch (cause) { setError(errorMessage(cause)); return; }
    const scope = begin(`review:${candidate.id}`); if (!scope) return;
    try {
      const updated = await scope.request<LearningCandidate>(`${scope.path}/candidates/${encodeURIComponent(candidate.id)}`, {
        method: 'PATCH', body: JSON.stringify(payload), signal: scope.controller.signal,
      });
      if (!isCurrent(scope)) return;
      setData(previous => previous ? replaceLearningCandidate(previous, updated) : previous);
      discardDraft(candidate.id);
      setPreview(undefined);
      setNotice(decision === 'approve' ? 'Conhecimento aprovado para testes. O atendimento atual permanece com a configuração vigente.' :
        'Sugestão descartada. Ela não será reaberta automaticamente pela coleta.');
    } catch (cause) {
      if (!isCurrent(scope)) return;
      const conflict = typeof cause === 'object' && cause !== null && 'status' in cause && cause.status === 409;
      setError(conflict ? 'Outra revisão atualizou esta sugestão. Sua edição foi preservada; confira a versão atual antes de decidir novamente.' : errorMessage(cause));
      if (conflict) {
        try { await load(scope); }
        catch { if (isCurrent(scope)) setError('A sugestão foi alterada e a lista não pôde ser atualizada. Sua edição foi preservada. Clique em Atualizar antes de tentar novamente.'); }
      }
    } finally { finish(scope); }
  }
  async function testKnowledge() {
    if (!question.trim()) return;
    const scope = begin('preview'); if (!scope) return;
    setPreview(undefined);
    try {
      const result = await scope.request<LearningPreview>(`${scope.path}/preview`, {
        method: 'POST', body: JSON.stringify({ question: question.trim() }), signal: scope.controller.signal,
      });
      if (isCurrent(scope)) setPreview(result);
    } catch (cause) { if (isCurrent(scope)) setError(errorMessage(cause)); }
    finally { finish(scope); }
  }

  // Hide the previous store immediately, before the effect resets local state.
  const data = context.current?.path === basePath && context.current.request === request ? snapshot : undefined;
  const disabled = !!busy || loading;
  const candidates = data?.candidates.filter(candidate => candidate.status === filter) ?? [];
  const total = data ? data.counts.pending + data.counts.approved + data.counts.rejected : 0;
  return <Panel title="Aprendizado dos atendimentos" description="Conhecimentos desta loja reunidos para revisão e teste. As aprovações ficam na base de testes; o atendimento atual continua com a configuração vigente."
    actions={<div className="flex flex-wrap gap-2">
      <button type="button" className="mf-button" disabled={!!busy} onClick={() => void refresh()}>{busy === 'refresh' ? 'Atualizando…' : 'Atualizar'}</button>
      <button type="button" className="mf-button mf-button--primary" disabled={disabled || !data} onClick={() => void analyze()}>{busy === 'analyze' ? 'Analisando…' : 'Analisar atendimentos'}</button>
    </div>}>
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-sm">{notice}</p>}
      {!data ? <p role="status" className="text-sm text-text-secondary">{loading ? 'Carregando conhecimentos…' : 'Use Atualizar para carregar os conhecimentos desta loja.'}</p> : <>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className={`rounded-full px-3 py-1 font-semibold ${data.collectionEnabled ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300' : 'bg-background text-text-secondary'}`}>
            {data.collectionEnabled ? 'Observando atendimentos' : 'Coleta automática pausada'}
          </span>
          <span className="text-xs text-text-secondary">Última análise: {formatDate(data.lastAnalyzedAt)}</span>
        </div>
        <p className="text-sm text-text-secondary">As sugestões trazem respostas objetivas sobre estacionamento, Wi-Fi, animais de estimação, acessibilidade e reservas. Outros assuntos continuam nas configurações da loja.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {([['pending', 'Conhecimentos em revisão'], ['approved', 'Base aprovada para testes'], ['rejected', 'Sugestões descartadas']] as const).map(([status, label]) =>
            <button key={status} type="button" aria-pressed={filter === status} onClick={() => setFilter(status)}
              className={`rounded-xl border p-3 text-left ${filter === status ? 'border-emerald-500 bg-emerald-500/10' : 'border-border'}`}>
              <span className="block text-xs text-text-secondary">{label}</span><span className="block text-2xl font-bold">{data.counts[status]}</span>
            </button>)}
        </div>
        {data.signals.length > 0 && <details className="rounded-xl border border-border p-3">
          <summary className="cursor-pointer text-sm font-semibold">Sinais observados nos atendimentos</summary>
          <p className="mt-2 text-xs text-text-secondary">Indicadores para acompanhamento. Uma alteração de carrinho ou pedido de esclarecimento pode fazer parte de um atendimento normal.</p>
          <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2">{data.signals.map(signal => <li key={signal.code} className="flex justify-between gap-3 rounded-lg bg-background p-2"><span>{signal.label}</span><strong>{signal.count}</strong></li>)}</ul>
        </details>}
        <section className="space-y-3" aria-label="Sugestões de conhecimento">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{statusLabels[filter]}</h3>
            <span className="text-xs text-text-secondary">{data.candidates.length} de {total} sugestões na lista recente</span></div>
          {candidates.length === 0 && <p className="rounded-xl bg-background p-4 text-sm text-text-secondary">
            {total === 0 ? 'As respostas humanas sobre informações gerais da loja poderão gerar sugestões aqui, conforme os atendimentos forem analisados.' :
              `Nenhuma sugestão com este status entre os ${data.candidates.length} registros mais recentes.`}
          </p>}
          {candidates.map(candidate => {
            const draft = drafts[candidate.id];
            const conflict = !!draft && draft.revision !== candidate.revision;
            return <article key={candidate.id} className="space-y-3 rounded-xl border border-border p-3 sm:p-4">
              <div className="flex flex-wrap justify-between gap-2"><span className="text-xs font-semibold text-text-secondary">{statusLabels[candidate.status]}</span>
                <span className="text-xs text-text-secondary">{candidate.occurrences} ocorrência{candidate.occurrences === 1 ? '' : 's'} · {formatDate(candidate.lastSeenAt)}</span></div>
              {draft ? <div className="space-y-3">
                {conflict && <div role="alert" className="rounded-lg bg-amber-500/10 p-3 text-sm">
                  <p>Uma nova revisão está disponível. Sua edição foi mantida para comparação.</p>
                  <p className="mt-2 whitespace-pre-wrap"><strong>Pergunta atual:</strong> {candidate.question}</p>
                  <p className="mt-1 whitespace-pre-wrap"><strong>Resposta atual:</strong> {candidate.answer}</p>
                  <button type="button" className="mf-button mt-2" disabled={disabled} onClick={() => edit(candidate)}>Carregar versão atual</button>
                </div>}
                <label className="block text-sm">Pergunta<input className="field mt-1" maxLength={150} disabled={disabled} value={draft.question}
                  onChange={event => setDrafts(previous => ({ ...previous, [candidate.id]: { ...draft, question: event.target.value } }))}/></label>
                <label className="block text-sm">Resposta<textarea className="field mt-1 min-h-24" maxLength={400} disabled={disabled} value={draft.answer}
                  onChange={event => setDrafts(previous => ({ ...previous, [candidate.id]: { ...draft, answer: event.target.value } }))}/></label>
              </div> : <><h4 className="whitespace-pre-wrap font-semibold">{candidate.question}</h4><p className="whitespace-pre-wrap text-sm">{candidate.answer}</p></>}
              <p className="text-xs text-text-secondary">{candidate.reason}</p>
              <div className="flex flex-wrap gap-2">
                {(candidate.status !== 'approved' || !!draft) && <button type="button" className="mf-button mf-button--primary" disabled={disabled || conflict}
                  onClick={() => void decide(candidate, 'approve')}>{draft ? 'Aprovar edição para testes' : 'Aprovar para testes'}</button>}
                {!draft ? <button type="button" className="mf-button" disabled={disabled} onClick={() => edit(candidate)}>Revisar texto</button> :
                  <button type="button" className="mf-button" disabled={disabled} onClick={() => discardDraft(candidate.id)}>Cancelar edição</button>}
                {candidate.status !== 'rejected' && <button type="button" className="mf-button" disabled={disabled || conflict} onClick={() => void decide(candidate, 'reject')}>Descartar sugestão</button>}
              </div>
            </article>;
          })}
        </section>
        <section className="space-y-3 rounded-xl border border-border p-3 sm:p-4" aria-label="Teste de conhecimentos aprovados">
          <h3 className="font-semibold">Testar a base aprovada</h3>
          <p className="text-sm text-text-secondary">Consulte uma pergunta usando os conhecimentos aprovados desta loja. Este teste não envia mensagens, cria pedidos ou consome créditos de IA.</p>
          <label className="block text-sm">Pergunta de teste<input className="field mt-1" maxLength={300} value={question} disabled={disabled}
            placeholder="Ex.: vocês têm estacionamento?" onChange={event => { setQuestion(event.target.value); setPreview(undefined); }}
            onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); if (!disabled) void testKnowledge(); } }}/></label>
          <button type="button" className="mf-button" disabled={disabled || !question.trim()} onClick={() => void testKnowledge()}>{busy === 'preview' ? 'Testando…' : 'Testar conhecimento'}</button>
          {preview && <div role="status" className="space-y-2 rounded-xl bg-background p-3 text-sm">
            <p className="font-semibold">{preview.matched ? 'Resposta da base aprovada' : 'Nenhuma resposta aprovada encontrada'}</p>
            {preview.answer && <p className="whitespace-pre-wrap">{preview.answer}</p>}
            <p className="text-text-secondary">{preview.message}</p>
          </div>}
        </section>
      </>}
    </div>
  </Panel>;
}
