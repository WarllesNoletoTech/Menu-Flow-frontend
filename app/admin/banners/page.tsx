'use client';

import { ArrowDown, ArrowUp, Eye, EyeOff, Image as ImageIcon, Images, Link2, Monitor, Pencil, Plus, Search, Smartphone, Trash2, Upload } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { apiUrl } from '../../../lib/api';
import { useDashboard } from '../../../components/dashboard/DashboardContext';
import { Dialog, EmptyState, MetricCard, PageHeader, StatusBadge } from '../../../components/ui/dashboard';

type BannerForm = {
  name: string;
  title: string;
  description: string;
  desktopImageUrl: string;
  mobileImageUrl: string;
  targetUrl: string;
  active: boolean;
  sortOrder: number;
};

type Banner = Omit<BannerForm, 'title' | 'description' | 'targetUrl'> & {
  _id: string;
  title?: string;
  description?: string;
  targetUrl?: string;
};

const initialForm: BannerForm = {
  name: '',
  title: '',
  description: '',
  desktopImageUrl: '',
  mobileImageUrl: '',
  targetUrl: '',
  active: true,
  sortOrder: 0,
};

const safeTargetUrl = (value: string) =>
  !value.trim() ||
  (/^\/(?!\/)/.test(value.trim()) && !/[\\\r\n]/.test(value.trim())) ||
  /^https:\/\/[^\s]+$/i.test(value.trim());

function Preview({ url, mobile = false }: { url: string; mobile?: boolean }) {
  const [failedUrl, setFailedUrl] = useState<string>();
  const src = url.startsWith('/public/home-banners/') ? apiUrl(url) : url.trim();
  useEffect(() => setFailedUrl(undefined), [src]);
  const ready = (/^https?:\/\/[^\s]+$/i.test(src) || src.startsWith('blob:')) && failedUrl !== src;
  return (
    <div className={`overflow-hidden rounded-lg border border-border bg-background ${mobile ? 'aspect-[4/5]' : 'aspect-[3/1]'}`}>
      {ready ? (
        // Legacy HTTPS URLs and persisted uploads both remain supported.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} loading="lazy" alt={mobile ? 'Prévia do banner para celular' : 'Prévia do banner para computador'} onError={() => setFailedUrl(src)} className="h-full w-full object-cover" />
      ) : (
        <div className="grid h-full place-content-center gap-1 px-1 text-center text-xs text-text-secondary">
          <ImageIcon aria-hidden size={18} className="mx-auto" />
          <span>{failedUrl === src ? 'Imagem indisponível' : 'Prévia'}</span>
        </div>
      )}
    </div>
  );
}

const MAX_BYTES = 3 * 1024 * 1024;
const allowedImages = ['image/jpeg','image/png','image/webp'];
function FilePreview({ file, url, mobile = false }: { file?: File; url: string; mobile?: boolean }) {
  const [preview,setPreview] = useState('');
  useEffect(() => { if(!file) {setPreview('');return;} const objectUrl=URL.createObjectURL(file);setPreview(objectUrl);return()=>URL.revokeObjectURL(objectUrl); },[file]);
  return <Preview url={file ? preview : url} mobile={mobile}/>;
}

export default function BannersPage() {
  const { request } = useDashboard();
  const [items, setItems] = useState<Banner[]>();
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(initialForm);
  const [desktopFile,setDesktopFile] = useState<File>();
  const [mobileFile,setMobileFile] = useState<File>();
  const [editing, setEditing] = useState<Banner | null>();
  const [deleting, setDeleting] = useState<Banner>();
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      setItems(await request<Banner[]>('/admin/home-banners'));
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : 'Não foi possível carregar os banners.');
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => { void load(); }, [load]);

  function begin(item?: Banner) {
    setEditing(item ?? null);
    setDesktopFile(undefined);setMobileFile(undefined);
    setForm(item ? {
      name: item.name,
      title: item.title || '',
      description: item.description || '',
      desktopImageUrl: item.desktopImageUrl,
      mobileImageUrl: item.mobileImageUrl,
      targetUrl: item.targetUrl || '',
      active: item.active,
      sortOrder: item.sortOrder,
    } : initialForm);
    setActionError('');
  }

  function close() {
    if (busy) return;
    setEditing(undefined);
    setDeleting(undefined);
    setActionError('');
  }

  async function mutate(path: string, method: string, body?: Partial<BannerForm> | FormData) {
    if (busy) return;
    setBusy(true);
    setActionError('');
    try {
      await request(path, { method, ...(body !== undefined && { body: body instanceof FormData ? body : JSON.stringify(body) }) });
      setEditing(undefined);
      setDeleting(undefined);
      await load();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Não foi possível atualizar o banner.');
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!safeTargetUrl(form.targetUrl)) {
      setActionError('Informe um caminho interno ou uma URL segura iniciada por https://.');
      return;
    }
    if (!editing && (!desktopFile || !mobileFile)) { setActionError('Selecione as duas imagens do banner.'); return; }
    const { desktopImageUrl, mobileImageUrl, ...metadata } = form;
    const payload = new FormData(); payload.append('payload', JSON.stringify(metadata));
    if (desktopFile) payload.append('desktop', desktopFile);
    if (mobileFile) payload.append('mobile', mobileFile);
    await mutate(editing ? `/admin/home-banners/${editing._id}/upload` : '/admin/home-banners/upload', editing ? 'PATCH' : 'POST', payload);
  }

  function chooseImage(file: File | undefined, mobile: boolean) {
    const setter = mobile ? setMobileFile : setDesktopFile;
    if (file && (!allowedImages.includes(file.type) || file.size>MAX_BYTES || file.size===0)) { setter(undefined);setActionError('Escolha um arquivo JPG, PNG ou WebP válido de até 3 MB.');return; }
    setter(file);setActionError('');
  }
  const loaded = !loading && !loadError ? items : undefined;
  const active = loaded?.filter((item) => item.active).length;
  const term = search.trim().toLocaleLowerCase('pt-BR');
  const shown = loaded?.filter((item) => `${item.name} ${item.title ?? ''}`.toLocaleLowerCase('pt-BR').includes(term));

  function move(item: Banner, index: number, direction: 'up' | 'down') {
    const neighbor = loaded?.[index + (direction === 'up' ? -1 : 1)];
    if (!neighbor) return;
    const sortOrder = direction === 'up' ? Math.max(0, neighbor.sortOrder - 1) : neighbor.sortOrder + 1;
    void mutate(`/admin/home-banners/${item._id}`, 'PATCH', { sortOrder });
  }

  return (
    <section className="mx-auto max-w-7xl space-y-6">
      <PageHeader
        title="Banners da página inicial"
        description="Organize as imagens promocionais e os destinos exibidos no portal público."
        actions={<button type="button" className="mf-button mf-button--primary" disabled={busy} onClick={() => begin()}><Plus aria-hidden size={19} /> Adicionar banner</button>}
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <MetricCard label="Total de banners" value={loaded?.length ?? '—'} icon={<Images size={19} />} />
        <MetricCard label="Publicados" value={active ?? '—'} icon={<Eye size={19} />} detail="Ativos no portal" />
        <MetricCard label="Inativos" value={loaded && active !== undefined ? loaded.length - active : '—'} icon={<EyeOff size={19} />} />
        <MetricCard label="Com link de destino" value={loaded?.filter((item) => Boolean(item.targetUrl)).length ?? '—'} icon={<Link2 size={19} />} />
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-lg font-bold">Biblioteca de banners</h2>
        {loaded && loaded.length > 0 && (
          <label className="relative w-full sm:w-72">
            <span className="sr-only">Buscar banners</span>
            <Search aria-hidden size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" />
            <input className="field !mt-0 !pl-10" placeholder="Nome ou título do banner" value={search} onChange={(event) => setSearch(event.target.value)} />
          </label>
        )}
      </div>

      {actionError && editing === undefined && !deleting && <p role="alert" className="rounded-xl border border-danger/30 p-3 text-sm text-danger">{actionError}</p>}

      {loading ? (
        <div role="status" className="grid gap-4 xl:grid-cols-2">
          <span className="sr-only">Carregando banners</span>
          <div className="mf-card h-52 animate-pulse" />
          <div className="mf-card h-52 animate-pulse" />
        </div>
      ) : loadError ? (
        <div className="mf-card p-5" role="alert"><EmptyState title="Erro ao carregar os banners" description={loadError} action={<button type="button" className="mf-button" onClick={() => void load()}>Tentar novamente</button>} /></div>
      ) : !shown?.length ? (
        <div className="mf-card p-5">
          <EmptyState
            title={term ? 'Nenhum banner encontrado' : 'Nenhum banner cadastrado'}
            description={term ? 'Ajuste o termo de busca.' : 'Adicione uma campanha ou imagem em destaque para o portal.'}
            action={!term && <button type="button" className="mf-button mf-button--primary" onClick={() => begin()}><Plus aria-hidden size={18} /> Adicionar banner</button>}
          />
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {shown.map((item) => {
            const index = loaded?.indexOf(item) ?? 0;
            return (
              <article key={item._id} className="mf-card flex min-w-0 flex-col gap-4 p-4 sm:p-5">
                <header className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="break-words text-lg font-bold">{item.name}</h3>
                    <p className="mt-0.5 text-sm text-text-secondary">Ordem de exibição {item.sortOrder}</p>
                  </div>
                  <StatusBadge tone={item.active ? 'success' : 'neutral'}>{item.active ? 'Publicado' : 'Inativo'}</StatusBadge>
                </header>
                <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(72px,26%)] gap-3 rounded-xl bg-background p-3">
                  <figure className="min-w-0">
                    <figcaption className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-text-secondary"><Monitor aria-hidden size={15} /> Desktop</figcaption>
                    <Preview url={item.desktopImageUrl} />
                  </figure>
                  <figure className="min-w-0">
                    <figcaption className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-text-secondary"><Smartphone aria-hidden size={15} /> Celular</figcaption>
                    <Preview url={item.mobileImageUrl} mobile />
                  </figure>
                </div>
                <div className="min-w-0 flex-1 space-y-1 text-sm">
                  {item.title && <p className="break-words font-semibold">{item.title}</p>}
                  {item.description && <p className="break-words text-text-secondary">{item.description}</p>}
                  {item.targetUrl && <p className="flex gap-2 text-text-secondary"><Link2 aria-hidden size={16} className="mt-0.5 shrink-0" /><span className="break-all">{item.targetUrl}</span></p>}
                </div>
                <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <div className="flex gap-2">
                    <button type="button" className="mf-button" disabled={busy || index <= 0} aria-label={`Subir ${item.name}`} title="Subir" onClick={() => move(item, index, 'up')}><ArrowUp aria-hidden size={16} /></button>
                    <button type="button" className="mf-button" disabled={busy || index >= (loaded?.length ?? 0) - 1} aria-label={`Descer ${item.name}`} title="Descer" onClick={() => move(item, index, 'down')}><ArrowDown aria-hidden size={16} /></button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="mf-button" disabled={busy} onClick={() => begin(item)}><Pencil aria-hidden size={15} /> Editar</button>
                    <button type="button" className="mf-button" disabled={busy} onClick={() => void mutate(`/admin/home-banners/${item._id}`, 'PATCH', { active: !item.active })}>{item.active ? 'Desativar' : 'Ativar'}</button>
                    <button type="button" className="mf-button" disabled={busy} aria-label={`Excluir ${item.name}`} title="Excluir" onClick={() => { setActionError(''); setDeleting(item); }}><Trash2 aria-hidden size={15} /></button>
                  </div>
                </footer>
              </article>
            );
          })}
        </div>
      )}

      {editing !== undefined && (
        <Dialog title={editing ? 'Editar banner' : 'Adicionar banner'} onClose={close} wide>
          <form onSubmit={save} className="space-y-5">
            {actionError && <p role="alert" className="rounded-xl border border-danger/30 p-3 text-sm text-danger">{actionError}</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold">Nome interno<input autoFocus required maxLength={120} className="field" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
              <label className="block text-sm font-semibold">Título<input maxLength={160} className="field" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
              <label className="block text-sm font-semibold sm:col-span-2">Descrição<textarea maxLength={500} rows={3} className="field resize-y" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
            </div>
            <div className="grid gap-4 border-t border-border pt-4 md:grid-cols-2">
              <section className="min-w-0 space-y-3 rounded-xl bg-background p-3">
                <label className="block text-sm font-semibold">Imagem para computador
                  <span className="flex items-center gap-2 text-text-secondary font-normal mt-2"><Upload size={16}/> Selecionar imagem</span><input required={!editing} disabled={busy} type="file" accept="image/jpeg,image/png,image/webp" className="field" onChange={event=>{chooseImage(event.target.files?.[0],false);if(event.target.files?.[0]&&(!allowedImages.includes(event.target.files[0].type)||event.target.files[0].size>MAX_BYTES||event.target.files[0].size===0))event.target.value='';}}/>
                </label>
                <p className="text-xs text-text-secondary">JPG, PNG ou WebP · até 3 MB · recomendado 1920 × 640 px.</p>
                <FilePreview file={desktopFile} url={form.desktopImageUrl} />
              </section>
              <section className="min-w-0 space-y-3 rounded-xl bg-background p-3">
                <label className="block text-sm font-semibold">Imagem para celular
                  <span className="flex items-center gap-2 text-text-secondary font-normal mt-2"><Upload size={16}/> Selecionar imagem</span><input required={!editing} disabled={busy} type="file" accept="image/jpeg,image/png,image/webp" className="field" onChange={event=>{chooseImage(event.target.files?.[0],true);if(event.target.files?.[0]&&(!allowedImages.includes(event.target.files[0].type)||event.target.files[0].size>MAX_BYTES||event.target.files[0].size===0))event.target.value='';}}/>
                </label>
                <p className="text-xs text-text-secondary">JPG, PNG ou WebP · até 3 MB · recomendado 1080 × 1350 px.</p>
                <div className="w-28"><FilePreview file={mobileFile} url={form.mobileImageUrl} mobile /></div>
              </section>
            </div>
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_145px]">
              <label className="block text-sm font-semibold">Link de redirecionamento
                <input type="text" inputMode="url" maxLength={2048} placeholder="/sabor-da-praca ou https://…" className="field" value={form.targetUrl} onChange={(event) => setForm({ ...form, targetUrl: event.target.value })} />
                <small className="mt-1 block font-normal text-text-secondary">Opcional. Use uma rota interna ou uma URL HTTPS.</small>
              </label>
              <label className="block text-sm font-semibold">Ordem de exibição<input required min="0" type="number" className="field" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: Number(event.target.value) })} /></label>
            </div>
            <label className="flex items-center gap-3 rounded-xl border border-border p-3 text-sm font-semibold">
              <input type="checkbox" className="h-5 w-5" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} />
              Exibir este banner no portal
            </label>
            <footer className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
              <button type="button" className="mf-button" disabled={busy} onClick={close}>Cancelar</button>
              <button type="submit" className="mf-button mf-button--primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar banner'}</button>
            </footer>
          </form>
        </Dialog>
      )}

      {deleting && (
        <Dialog title="Excluir banner?" description={deleting.name} onClose={close}>
          {actionError && <p role="alert" className="mb-3 rounded-xl border border-danger/30 p-3 text-sm text-danger">{actionError}</p>}
          <p className="text-sm leading-6 text-text-secondary">A imagem será removida da biblioteca de banners do portal.</p>
          <footer className="mt-5 flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <button type="button" className="mf-button" disabled={busy} onClick={close}>Cancelar</button>
            <button type="button" className="mf-button mf-button--danger" disabled={busy} onClick={() => void mutate(`/admin/home-banners/${deleting._id}`, 'DELETE')}>{busy ? 'Excluindo…' : 'Excluir banner'}</button>
          </footer>
        </Dialog>
      )}
    </section>
  );
}
