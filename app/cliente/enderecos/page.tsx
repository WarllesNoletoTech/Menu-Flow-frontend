'use client';

import { Check, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { Dialog, EmptyState, LoadingState, PageHeader, Panel } from '../../../components/ui/dashboard';

type AddressForm = {
  label: string;
  street: string;
  number: string;
  neighborhood: string;
  city: string;
  state: string;
  zipCode: string;
  complement: string;
  reference: string;
  primary: boolean;
};
type Address = Omit<AddressForm, 'complement' | 'reference' | 'primary'> & { _id: string; complement?: string; reference?: string; primary?: boolean };
type Profile = { addresses: Address[] };

const blank: AddressForm = { label: '', street: '', number: '', neighborhood: '', city: '', state: '', zipCode: '', complement: '', reference: '', primary: false };
const fields = [
  ['label', 'Identificação', 'Ex.: Casa'],
  ['zipCode', 'CEP', '00000-000'],
  ['street', 'Rua', 'Nome da rua'],
  ['number', 'Número', 'Número do imóvel'],
  ['neighborhood', 'Bairro', 'Seu bairro'],
  ['complement', 'Complemento', 'Ex.: bloco ou apartamento'],
  ['reference', 'Referência', 'Ex.: próximo à praça'],
  ['city', 'Cidade', 'Sua cidade'],
  ['state', 'Estado', 'UF'],
] as const;

export default function Page() {
  const { request } = useDashboard();
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [form, setForm] = useState<AddressForm>(blank);
  const [editing, setEditing] = useState<string>();
  const [pendingDelete, setPendingDelete] = useState<Address>();
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string }>();
  const formHeading = useRef<HTMLHeadingElement>(null);

  const load = useCallback(async () => {
    try {
      const profile = await request<Profile>('/customer/me');
      setAddresses(profile.addresses ?? []);
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Não foi possível carregar os endereços.' });
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (showForm) formHeading.current?.focus();
  }, [showForm]);

  function openForm(address?: Address) {
    setEditing(address?._id);
    if (address) {
      const { label, street, number, neighborhood, city, state, zipCode, complement = '', reference = '', primary = false } = address;
      setForm({ label, street, number, neighborhood, city, state, zipCode, complement, reference, primary });
    } else {
      setForm(blank);
    }
    setFeedback(undefined);
    setShowForm(true);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      const next = await request<Address[]>(editing ? `/customer/addresses/${editing}` : '/customer/addresses', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(form),
      });
      setAddresses(next);
      setShowForm(false);
      setFeedback({ type: 'success', message: editing ? 'Endereço atualizado.' : 'Endereço cadastrado.' });
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Não foi possível salvar o endereço.' });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!pendingDelete || busy) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      const next = await request<Address[]>(`/customer/addresses/${pendingDelete._id}`, { method: 'DELETE' });
      setAddresses(next);
      setPendingDelete(undefined);
      setFeedback({ type: 'success', message: 'Endereço excluído.' });
    } catch (error) {
      setFeedback({ type: 'error', message: error instanceof Error ? error.message : 'Não foi possível excluir o endereço.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <PageHeader title="Meus endereços" description="Gerencie os endereços salvos nos seus pedidos ou cadastre outro local de entrega." actions={
        !showForm && <button type="button" className="mf-button mf-button--primary" onClick={() => openForm()}><Plus aria-hidden="true" className="h-4 w-4" /> Cadastrar endereço</button>
      } />

      {showForm && (
        <form onSubmit={(event) => void save(event)} className="mf-card p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
            <div>
              <h2 ref={formHeading} tabIndex={-1} className="text-xl font-bold text-text-primary">{editing ? 'Editar endereço' : 'Novo endereço'}</h2>
              <p className="mt-1 text-sm text-text-secondary">Campos com asterisco são obrigatórios.</p>
            </div>
            <button type="button" aria-label="Cancelar edição" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-border text-text-primary disabled:opacity-50" disabled={busy} onClick={() => { setShowForm(false); setFeedback(undefined); }}><X aria-hidden="true" className="h-4 w-4" /></button>
          </div>
          <fieldset disabled={busy} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {fields.map(([name, label, placeholder]) => (
              <label key={name} className={`text-sm font-semibold text-text-primary ${name === 'street' ? 'lg:col-span-2' : ''}`}>
                {label}{name !== 'complement' && name !== 'reference' && ' *'}
                <input className="field" name={name} required={name !== 'complement' && name !== 'reference'} inputMode={name === 'zipCode' ? 'numeric' : 'text'} value={form[name]} placeholder={placeholder} onChange={(event) => setForm({ ...form, [name]: event.target.value })} />
              </label>
            ))}
            <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-text-primary sm:col-span-2 lg:col-span-3">
              <input type="checkbox" className="h-4 w-4" checked={form.primary} onChange={(event) => setForm({ ...form, primary: event.target.checked })} />
              Definir como principal
            </label>
          </fieldset>
          <footer className="mt-4 flex flex-wrap justify-end gap-3 border-t border-border pt-4">
            <button type="button" disabled={busy} onClick={() => setShowForm(false)} className="min-h-11 rounded-xl border border-border px-4 text-sm font-semibold text-text-primary disabled:opacity-50">Cancelar</button>
            <button type="submit" disabled={busy} className="min-h-11 rounded-xl bg-lime px-4 text-sm font-extrabold text-[#0F141A] disabled:opacity-50">{busy ? 'Salvando…' : 'Salvar endereço'}</button>
          </footer>
        </form>
      )}

      {feedback && (
        <p role={feedback.type === 'error' ? 'alert' : 'status'} className={`rounded-xl border p-4 text-sm font-semibold ${feedback.type === 'error' ? 'border-danger/30 bg-danger/10 text-danger' : 'border-success/30 bg-success/10 text-success'}`}>{feedback.message}</p>
      )}

      {loading ? (
        <LoadingState label="Carregando endereços" />
      ) : addresses.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {addresses.map((address) => (
            <article key={address._id} className="mf-card flex min-w-0 flex-col p-5">
              <header className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-success/10 text-success"><MapPin aria-hidden="true" className="h-5 w-5" /></span>
                  <h2 className="break-words font-bold text-text-primary">{address.label}</h2>
                </div>
                {address.primary && <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2.5 py-1 text-xs font-bold text-success"><Check aria-hidden="true" className="h-3 w-3" />Principal</span>}
              </header>
              <address className="mt-5 pb-4 text-sm not-italic leading-6 text-text-secondary">
                <p>{address.street}, {address.number}{address.complement && ` · ${address.complement}`}</p>
                <p>{address.neighborhood} · {address.city}/{address.state}</p>
                <p>CEP {address.zipCode}</p>
                {address.reference && <p>Referência: {address.reference}</p>}
              </address>
              <footer className="mt-auto flex flex-wrap gap-2 border-t border-border pt-4">
                <button type="button" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-semibold text-text-primary" onClick={() => openForm(address)}><Pencil aria-hidden="true" className="h-4 w-4" />Editar</button>
                <button type="button" className="inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-danger hover:bg-danger/10" onClick={() => { setFeedback(undefined); setPendingDelete(address); }}><Trash2 aria-hidden="true" className="h-4 w-4" />Excluir</button>
              </footer>
            </article>
          ))}
        </div>
      ) : !showForm && feedback?.type !== 'error' && (
        <Panel><EmptyState title="Nenhum endereço cadastrado" description="Salve um endereço para reutilizá-lo nos próximos pedidos." /></Panel>
      )}

      {pendingDelete && (
        <Dialog title="Excluir endereço?" description={`${pendingDelete.label} será removido da sua conta.`} onClose={() => { if (!busy) setPendingDelete(undefined); }}>
          {feedback?.type === 'error' && <p role="alert" className="mt-3 text-sm font-semibold text-danger">{feedback.message}</p>}
          <div className="mt-5 flex flex-wrap justify-end gap-3">
            <button type="button" disabled={busy} onClick={() => setPendingDelete(undefined)} className="mf-button">Voltar</button>
            <button type="button" disabled={busy} onClick={() => void remove()} className="mf-button mf-button--danger">{busy ? 'Excluindo…' : 'Excluir endereço'}</button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
