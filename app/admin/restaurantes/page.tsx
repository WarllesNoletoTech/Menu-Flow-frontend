'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, Building2, CircleCheck, CircleMinus, CircleX, Ellipsis, Plus, Search, Store } from 'lucide-react';
import type { FormEvent, InvalidEvent, ReactNode } from 'react';
import { Fragment, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PasswordField } from '../../../components/auth/PasswordField';
import { ImageUrlField } from '../../../components/admin/ImageUrlField';
import { LocationSelects } from '../../../components/locations/LocationSelects';
import { ChartCard } from '../../../components/ui/charts';
import { Dialog, EmptyState, ErrorState, LoadingState, MetricCard, PageHeader, Pagination, Panel, StatusBadge } from '../../../components/ui/dashboard';
import { ADMIN_ANALYTICS_TIMEZONE, adminCount, adminDateRange } from '../../../lib/admin-analytics';
import { money } from '../../../lib/finance-display';
import { apiUrl } from '../../../lib/api';
import { clearSession, getSession } from '../../../lib/auth';
import { legacyEstablishmentLabel, type EstablishmentTypeOption } from '../../../lib/public-restaurants';

type Owner = { id: string; name: string; email: string; phone?: string; reportWhatsapp?: string; active: boolean };
type StoreUser = Owner & { role: 'RESTAURANT_ADMIN' | 'EMPLOYEE' };
type Restaurant = {
  _id: string;
  name: string;
  slug: string;
  tradeName?: string;
  cnpj?: string;
  email?: string;
  phone?: string;
  whatsapp?: string;
  orderWhatsapp?: string;
  instagram?: string;
  address?: string;
  state?: string;
  city?: string;
  description?: string;
  logoUrl?: string;
  bannerUrl?: string;
  bannerDesktopUrl?: string;
  bannerMobileUrl?: string;
  mapUrl?: string;
  pickupInstructions?: string;
  establishmentType?: string;
  establishmentTypeId?: string;
  establishmentTypeName?: string;
  restaurantCategories: string[];
  open: boolean;
  blocked: boolean;
  owner?: Owner | null;
  employeeCount: number;
  createdAt?: string;
};
type RestaurantForm = {
  name: string;
  slug: string;
  tradeName: string;
  establishmentTypeId: string;
  cnpj: string;
  email: string;
  phone: string;
  whatsapp: string;
  orderWhatsapp: string;
  instagram: string;
  address: string;
  state: string;
  city: string;
  description: string;
  logoUrl: string;
  bannerUrl: string;
  bannerDesktopUrl: string;
  bannerMobileUrl: string;
  mapUrl: string;
  pickupInstructions: string;
};
type UserForm = { name: string; email: string; phone: string; reportWhatsapp: string; active: boolean; password: string; confirmPassword: string };

const blankRestaurant: RestaurantForm = {
  name: '', slug: '', tradeName: '', establishmentTypeId: '', cnpj: '', email: '', phone: '', whatsapp: '', orderWhatsapp: '', instagram: '', address: '', state: '', city: '', description: '', logoUrl: '', bannerUrl: '', bannerDesktopUrl: '', bannerMobileUrl: '', mapUrl: '', pickupInstructions: '',
};
const blankUser: UserForm = { name: '', email: '', phone: '', reportWhatsapp: '', active: true, password: '', confirmPassword: '' };


function normalizeSlug(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

export default function AdminRestaurantsPage() {
  const router = useRouter();
  const [items, setItems] = useState<Restaurant[]>([]);
  const [balances, setBalances] = useState<Record<string, { pending: number; overdue: number; amountCents: number; overdueCents: number }> | null>(null);
  const [establishmentTypes, setEstablishmentTypes] = useState<EstablishmentTypeOption[]>([]);
  const [message, setMessage] = useState('Carregando…');
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [geo, setGeo] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('all');
  const [form, setForm] = useState<RestaurantForm>(blankRestaurant);
  const [ownerForm, setOwnerForm] = useState<UserForm>(blankUser);
  const [sameEmail, setSameEmail] = useState(false);
  const [employeeForm, setEmployeeForm] = useState<UserForm>(blankUser);
  const [userEditForm, setUserEditForm] = useState<UserForm>(blankUser);
  const [editing, setEditing] = useState<string>();
  const [showForm, setShowForm] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [editingOwnerId, setEditingOwnerId] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');
  const [formError, setFormError] = useState('');
  const [addingOwner, setAddingOwner] = useState<Restaurant>();
  const [addingEmployee, setAddingEmployee] = useState<Restaurant>();
  const [expanded, setExpanded] = useState<string>();
  const [storeUsers, setStoreUsers] = useState<Record<string, StoreUser[]>>({});
  const [editingUser, setEditingUser] = useState<{ restaurant: Restaurant; user: StoreUser }>();

  function sessionOrRedirect() {
    const session = getSession();
    if (!session || session.user.role !== 'SUPER_ADMIN') {
      clearSession();
      router.replace('/login?returnTo=/admin/restaurantes');
      return null;
    }
    return session;
  }

  async function request(path: string, init?: RequestInit) {
    const session = sessionOrRedirect();
    if (!session) throw new Error('Sua sessão expirou. Faça login novamente.');
    let response: Response;
    try {
      response = await fetch(apiUrl(path), {
        ...init,
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
          ...init?.headers,
        },
      });
    } catch {
      throw new Error('Não foi possível conectar ao servidor. Tente novamente.');
    }
    const result = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
    if (response.status === 401) {
      clearSession();
      router.replace('/login?returnTo=/admin/restaurantes');
      throw new Error('Sua sessão expirou. Faça login novamente.');
    }
    if (!response.ok) {
      const apiMessage = Array.isArray(result?.message) ? result.message[0] : result?.message;
      const fallback: Record<number, string> = {
        400: 'Verifique os dados informados.',
        403: 'Você não possui permissão para esta ação.',
        404: 'Registro ou endpoint não encontrado.',
        409: 'Há um conflito com dados já cadastrados.',
        429: 'Muitas tentativas. Aguarde e tente novamente.',
        500: 'O servidor encontrou um problema.',
        503: 'O servidor está temporariamente indisponível.',
      };
      throw new Error(apiMessage || fallback[response.status] || `Não foi possível concluir a operação (HTTP ${response.status}).`);
    }
    return result;
  }

  async function load() {
    setLoading(true);
    setLoadError('');
    setBalances(null);
    try {
      const [result, typeResult, balanceResult] = await Promise.all([request('/restaurants'), request('/establishment-types'), request('/billing/monthly-balances').catch(() => null)]);
      if (Array.isArray(balanceResult)) setBalances(Object.fromEntries(balanceResult.map((row: { restaurantId: string; pending: number; overdue: number; amountCents: number; overdueCents: number }) => [row.restaurantId, row])));
      setItems(result as unknown as Restaurant[]);
      setEstablishmentTypes((typeResult as unknown as Array<EstablishmentTypeOption & { active: boolean }>).filter((item) => item.active));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Não foi possível carregar os estabelecimentos.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(
    () => items.filter((item) =>
      (!deferredSearch.trim() || [item.name, item.slug, item.tradeName, item.city, item.owner?.name].join(' ').toLocaleLowerCase('pt-BR').includes(deferredSearch.trim().toLocaleLowerCase('pt-BR'))) &&
      (!type || item.establishmentTypeId === type) &&
      (!geo || storeLocation(item) === geo) &&
      (status === 'all' || (status === 'blocked' ? item.blocked : status === 'active' ? !item.blocked : status === 'open' ? item.open && !item.blocked : !item.open && !item.blocked))),
    [items, deferredSearch, geo, type, status],
  );

  function invalid(event: InvalidEvent<HTMLFormElement>) {
    event.preventDefault();
    const field = event.target as HTMLInputElement;
    setFormError(`Revise o campo “${field.labels?.[0]?.childNodes[0]?.textContent?.trim() || field.name || 'obrigatório'}”.`);
    field.focus();
  }

  function validatePasswords(value: UserForm, target: (message: string) => void) {
    if (value.password !== value.confirmPassword) {
      target('As senhas não coincidem.');
      return false;
    }
    return true;
  }

  function fillRestaurant(item: Restaurant) {
    setForm({
      ...blankRestaurant,
      ...Object.fromEntries(Object.keys(blankRestaurant).map((key) => [key, item[key as keyof Restaurant] ?? blankRestaurant[key as keyof RestaurantForm]])),
      state: String(item.state ?? '').trim().toUpperCase(),
    } as RestaurantForm);
  }

  async function edit(item: Restaurant) {
    setLoadingDetail(true);
    setFormError('');
    setMessage('');
    try {
      const result = await request(`/restaurants/${item._id}/admin-detail`) as unknown as { establishment: Restaurant; owner: Owner | null };
      fillRestaurant(result.establishment);
      setOwnerForm(result.owner ? { ...blankUser, ...result.owner } : blankUser);
      setEditingOwnerId(result.owner?.id);
      setEditing(item._id);
      setShowForm(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível carregar o estabelecimento.');
    } finally {
      setLoadingDetail(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitting || !validatePasswords(ownerForm, setFormError)) return;
    setSubmitting(true);
    setFormError('');
    setMessage('');
    const normalizedSlug = normalizeSlug(form.slug || form.name);
    if (!normalizedSlug) {
      setFormError('Informe um nome válido para gerar o endereço público da loja.');
      setSubmitting(false);
      return;
    }
    const establishmentForm = { ...form, slug: normalizedSlug };
    if (form.slug !== normalizedSlug) setForm(establishmentForm);
    const owner = {
      name: ownerForm.name,
      email: ownerForm.email,
      phone: ownerForm.phone,
      reportWhatsapp: ownerForm.reportWhatsapp,
      active: ownerForm.active,
      ...(ownerForm.password ? { password: ownerForm.password } : {}),
    };
    try {
      if (editing) {
        await request(`/restaurants/${editing}/with-owner`, { method: 'PATCH', body: JSON.stringify({ establishment: establishmentForm, ...(editingOwnerId ? { owner: { userId: editingOwnerId, ...owner } } : {}) }) });
        setMessage(editingOwnerId ? 'Lojista atualizado com sucesso. Estabelecimento salvo com sucesso.' : 'Estabelecimento salvo com sucesso.');
      } else {
        await request('/restaurants/with-admin', { method: 'POST', body: JSON.stringify({ establishment: establishmentForm, owner: { name: ownerForm.name, email: ownerForm.email, phone: ownerForm.phone, reportWhatsapp: ownerForm.reportWhatsapp, password: ownerForm.password } }) });
        setMessage('Estabelecimento salvo com sucesso.');
      }
      setShowForm(false);
      setEditing(undefined);
      setEditingOwnerId(undefined);
      setSameEmail(false);
      setForm(blankRestaurant);
      setOwnerForm(blankUser);
      await load();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Não foi possível salvar o estabelecimento.');
    } finally {
      setSubmitting(false);
    }
  }

  async function addOwner(event: FormEvent) {
    event.preventDefault();
    if (!addingOwner || submitting || !validatePasswords(ownerForm, setModalError)) return;
    setSubmitting(true);
    setModalError('');
    try {
      await request(`/restaurants/${addingOwner._id}/owners`, { method: 'POST', body: JSON.stringify({ name: ownerForm.name, email: ownerForm.email, phone: ownerForm.phone, reportWhatsapp: ownerForm.reportWhatsapp, password: ownerForm.password }) });
      setAddingOwner(undefined);
      setOwnerForm(blankUser);
      setMessage('Lojista criado com sucesso.');
      await load();
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Não foi possível criar o lojista.');
    } finally {
      setSubmitting(false);
    }
  }

  async function addEmployee(event: FormEvent) {
    event.preventDefault();
    if (!addingEmployee || submitting || !validatePasswords(employeeForm, setModalError)) return;
    setSubmitting(true);
    setModalError('');
    try {
      await request(`/restaurants/${addingEmployee._id}/employees`, { method: 'POST', body: JSON.stringify({ name: employeeForm.name, email: employeeForm.email, phone: employeeForm.phone, password: employeeForm.password }) });
      setAddingEmployee(undefined);
      setEmployeeForm(blankUser);
      setMessage('Funcionário criado com sucesso.');
      await showUsers(addingEmployee, true);
      await load();
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Não foi possível criar o funcionário.');
    } finally {
      setSubmitting(false);
    }
  }

  async function updateUser(event: FormEvent) {
    event.preventDefault();
    if (!editingUser || submitting || !validatePasswords(userEditForm, setModalError)) return;
    setSubmitting(true);
    setModalError('');
    const restaurant = editingUser.restaurant;
    try {
      await request(`/restaurants/${restaurant._id}/users/${editingUser.user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: userEditForm.name,
          email: userEditForm.email,
          phone: userEditForm.phone,
          ...(editingUser.user.role === 'RESTAURANT_ADMIN' ? { reportWhatsapp: userEditForm.reportWhatsapp } : {}),
          active: userEditForm.active,
          ...(userEditForm.password ? { password: userEditForm.password } : {}),
        }),
      });
      setEditingUser(undefined);
      setUserEditForm(blankUser);
      setMessage('Usuário atualizado com sucesso.');
      await showUsers(restaurant, true);
      await load();
    } catch (error) {
      setModalError(error instanceof Error ? error.message : 'Não foi possível atualizar o usuário.');
    } finally {
      setSubmitting(false);
    }
  }

  async function deleteEmployee(restaurant: Restaurant, user: StoreUser) {
    if (!window.confirm(`Excluir ${user.name}? O histórico será preservado.`)) return;
    try {
      await request(`/restaurants/${restaurant._id}/employees/${user.id}`, { method: 'DELETE' });
      setMessage('Funcionário excluído com sucesso.');
      await showUsers(restaurant, true);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível excluir o funcionário.');
    }
  }

  async function showUsers(item: Restaurant, refresh = false) {
    if (!refresh && expanded === item._id) {
      setExpanded(undefined);
      return;
    }
    try {
      const users = await request(`/restaurants/${item._id}/users`) as unknown as StoreUser[];
      setStoreUsers((current) => ({ ...current, [item._id]: users }));
      setExpanded(item._id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível carregar os usuários.');
    }
  }

  async function toggle(item: Restaurant) {
    try {
      await request(`/restaurants/${item._id}`, { method: 'PATCH', body: JSON.stringify({ blocked: !item.blocked }) });
      setItems((current) => current.map((value) => (value._id === item._id ? { ...value, blocked: !value.blocked } : value)));
      setMessage('Estabelecimento salvo com sucesso.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível atualizar o estabelecimento.');
    }
  }

  function closeModals() {
    setAddingOwner(undefined);
    setAddingEmployee(undefined);
    setEditingUser(undefined);
    setModalError('');
  }

  function userFields(value: UserForm, change: (value: UserForm) => void, optionalPassword = false, reportWhatsapp = false) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        <label className="font-bold text-text-primary">Nome *
          <input required className="field" value={value.name} onChange={(event) => change({ ...value, name: event.target.value })} />
        </label>
        <label className="font-bold text-text-primary">E-mail de login *
          <input required type="email" className="field" value={value.email} onChange={(event) => change({ ...value, email: event.target.value })} />
        </label>
        <label className="font-bold text-text-primary">Telefone
          <input type="tel" autoComplete="tel" className="field" value={value.phone} onChange={(event) => change({ ...value, phone: event.target.value })} />
        </label>
        {reportWhatsapp && (
          <label className="font-bold text-text-primary">WhatsApp para relatórios *
            <input required className="field" placeholder="(94) 99999-9999" value={value.reportWhatsapp} onChange={(event) => change({ ...value, reportWhatsapp: event.target.value })} />
          </label>
        )}
        {optionalPassword && (
          <label className="font-bold text-text-primary">Status
            <select className="field" value={value.active ? 'active' : 'inactive'} onChange={(event) => change({ ...value, active: event.target.value === 'active' })}>
              <option value="active">Ativo</option>
              <option value="inactive">Inativo</option>
            </select>
          </label>
        )}
        <label className="font-bold text-text-primary">{optionalPassword ? 'Nova senha (opcional)' : 'Senha *'}
          <PasswordField required={!optionalPassword} minLength={8} autoComplete="new-password" className="field" value={value.password} onChange={(event) => change({ ...value, password: event.target.value })} />
        </label>
        <label className="font-bold text-text-primary">{optionalPassword ? 'Confirmar nova senha' : 'Confirmar senha *'}
          <PasswordField required={!optionalPassword} minLength={8} autoComplete="new-password" className="field" value={value.confirmPassword} onChange={(event) => change({ ...value, confirmPassword: event.target.value })} />
        </label>
      </div>
    );
  }

  const locations = [...new Set(items.map(storeLocation).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const pageSize = 12;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const currentMonth = adminDateRange('THIS_MONTH').start.slice(0, 7);
  const newStores = filtered.filter(item => item.createdAt && storeCalendarDay.format(new Date(item.createdAt)).startsWith(currentMonth)).length;

  function toggleCreation() {
    setForm(blankRestaurant);
    setOwnerForm(blankUser);
    setEditing(undefined);
    setEditingOwnerId(undefined);
    setFormError('');
    setSameEmail(false);
    setShowForm(!showForm);
  }

  return (
    <section className="space-y-6">
      <Link href="/admin" className="inline-flex items-center gap-2 text-sm font-semibold text-text-secondary hover:text-primary"><ArrowLeft size={15} /> Visão geral</Link>
      <PageHeader title="Estabelecimentos" description="Cadastre lojas, organize acessos e controle a operação." actions={
        <button type="button" className="mf-button mf-button--primary" onClick={toggleCreation}><Plus size={17} /> {showForm ? 'Cancelar cadastro' : 'Novo estabelecimento'}</button>
      } />

      {showForm && (
        <form onSubmit={submit} onInvalid={invalid} className="mf-panel p-4 sm:p-6">
          <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-[11px] font-black uppercase tracking-[.16em] text-primary">Cadastro e edição</span>
              <h2 className="mt-3 text-2xl font-black tracking-tight text-text-primary">{editing ? 'Editar estabelecimento' : 'Novo estabelecimento'}</h2>
              <p className="mt-1 text-sm text-text-secondary">Preencha os dados da loja, do responsável e da identidade visual.</p>
            </div>
            {loadingDetail && <span className="rounded-full bg-background px-3 py-1 text-xs font-black uppercase tracking-[.14em] text-text-secondary">Carregando detalhes…</span>}
          </div>

          <div className="mt-6 grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,.9fr)]">
            <SectionCard title="Dados do estabelecimento" description="Informações públicas, contato e localização da loja.">
              <div className="grid gap-4 md:grid-cols-2">
                {([
                  ['name', 'Nome *'], ['tradeName', 'Nome fantasia'], ['slug', 'Slug *'], ['cnpj', 'CNPJ'], ['email', 'E-mail comercial'], ['phone', 'Telefone'], ['whatsapp', 'WhatsApp administrativo'], ['orderWhatsapp', 'WhatsApp para pedidos'], ['instagram', 'Instagram'], ['address', 'Endereço'], ['mapUrl', 'Localização no mapa'], ['pickupInstructions', 'Instruções de retirada'],
                ] as Array<[keyof RestaurantForm, string]>).map(([key, label]) => (
                  <label className="font-bold text-text-primary" key={key}>
                    {label}
                    <input
                      required={key === 'name' || key === 'slug'}
                      pattern={key === 'slug' ? '[a-z0-9-]+' : undefined}
                      title={key === 'slug' ? 'Gerado automaticamente: use apenas letras minúsculas, números e hífen.' : undefined}
                      type={key === 'email' ? 'email' : 'text'}
                      className="field"
                      value={String(form[key])}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (key === 'name') {
                          const previousAutoSlug = normalizeSlug(form.name);
                          const nextSlug = !editing && (!form.slug || form.slug === previousAutoSlug) ? normalizeSlug(value) : form.slug;
                          setForm({ ...form, name: value, slug: nextSlug });
                        } else if (key === 'slug') {
                          setForm({ ...form, slug: normalizeSlug(value) });
                        } else {
                          setForm({ ...form, [key]: value });
                        }
                        if (key === 'email' && sameEmail) setOwnerForm({ ...ownerForm, email: value });
                      }}
                    />
                  </label>
                ))}
                <ImageUrlField label="URL do logo" value={form.logoUrl} onChange={(logoUrl) => setForm({ ...form, logoUrl })} type="logo" />
                <ImageUrlField label="URL do banner para computador" value={form.bannerDesktopUrl || form.bannerUrl} onChange={(bannerDesktopUrl) => setForm({ ...form, bannerDesktopUrl, bannerUrl: bannerDesktopUrl })} type="bannerDesktop" />
                <ImageUrlField label="URL do banner para celular" value={form.bannerMobileUrl} onChange={(bannerMobileUrl) => setForm({ ...form, bannerMobileUrl })} type="bannerMobile" />
                <label className="font-bold text-text-primary">Tipo *
                  <select required className="field" value={form.establishmentTypeId} onChange={(event) => setForm({ ...form, establishmentTypeId: event.target.value })}>
                    <option value="">Selecione</option>
                    {establishmentTypes.map((option) => <option value={option.id} key={option.id}>{option.name}</option>)}
                  </select>
                </label>
                <LocationSelects state={form.state} city={form.city} onState={(state) => setForm(current => ({ ...current, state, city: state === current.state ? current.city : '' }))} onCity={(city) => setForm(current => ({ ...current, city }))} />
                <label className="font-bold text-text-primary md:col-span-2">Descrição
                  <textarea className="field min-h-28 resize-y" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
                </label>
              </div>
            </SectionCard>

            <SectionCard title="Lojista responsável" description="Conta principal com acesso ao painel da empresa.">
              {(!editing || editingOwnerId) ? (
                <>
                  {userFields(ownerForm, setOwnerForm, !!editing, true)}
                  {!editing && (
                    <label className="mt-4 flex items-center gap-3 rounded-2xl border border-border bg-background/60 p-3 text-sm font-semibold text-text-primary">
                      <input
                        type="checkbox"
                        checked={sameEmail}
                        onChange={(event) => {
                          setSameEmail(event.target.checked);
                          setOwnerForm({ ...ownerForm, email: event.target.checked ? form.email : '' });
                        }}
                      />
                      Usar o mesmo e-mail do estabelecimento
                    </label>
                  )}
                </>
              ) : (
                <div className="rounded-[24px] border border-dashed border-border bg-background/55 p-5">
                  <p className="font-bold text-text-primary">Sem lojista vinculado</p>
                  <p className="mt-1 text-sm text-text-secondary">Crie a conta do responsável principal para liberar o acesso ao painel da loja.</p>
                  <button
                    type="button"
                    className="mt-4 rounded-2xl bg-ink px-4 py-2.5 text-sm font-black text-white shadow-sm"
                    onClick={() => {
                      const item = items.find((value) => value._id === editing);
                      if (item) {
                        setOwnerForm(blankUser);
                        setModalError('');
                        setAddingOwner(item);
                      }
                    }}
                  >
                    Criar lojista responsável
                  </button>
                </div>
              )}

              <div className="mt-5 rounded-[24px] border border-border bg-background/55 p-4 text-sm text-text-secondary">
                <b className="block text-text-primary">Dica de estrutura</b>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  <li>Cadastre logo e banners separados para desktop e mobile.</li>
                  <li>Utilize um slug curto e fácil de memorizar.</li>
                  <li>Informe o WhatsApp correto para pedidos e relatórios.</li>
                </ul>
              </div>
            </SectionCard>
          </div>

          {formError && <p role="alert" className="mt-5 rounded-[20px] border border-danger/20 bg-danger/10 p-4 text-sm font-semibold text-danger">{formError}</p>}

          <div className="mt-6 flex flex-col-reverse gap-3 border-t border-border pt-5 sm:flex-row sm:justify-end">
            <button type="button" onClick={() => { setShowForm(false); setEditing(undefined); setEditingOwnerId(undefined); setFormError(''); setSameEmail(false); }} className="mf-button">Fechar</button>
            <button type="submit" disabled={submitting} className="mf-button mf-button--primary">{submitting ? (editing ? 'Salvando...' : 'Cadastrando...') : editing ? 'Salvar edição' : 'Cadastrar estabelecimento e usuário'}</button>
          </div>
        </form>
      )}

      <Panel title="Localizar estabelecimentos" description={adminCount(filtered.length) + ' lojas nos filtros atuais'}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label className="text-sm font-semibold"><span className="flex items-center gap-1.5"><Search size={15} /> Buscar por loja ou lojista</span><input className="field" placeholder="Nome, slug ou responsável" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></label>
          <label className="text-sm font-semibold">Segmento<select className="field" value={type} onChange={event => { setType(event.target.value); setPage(1); }}>
            <option value="">Todos os tipos</option>{establishmentTypes.map(option => <option value={option.id} key={option.id}>{option.name}</option>)}
          </select></label>
          <label className="text-sm font-semibold">Cidade<select className="field" value={geo} onChange={event => { setGeo(event.target.value); setPage(1); }}>
            <option value="">Todas as cidades</option>{locations.map(location => <option key={location}>{location}</option>)}
          </select></label>
          <label className="text-sm font-semibold">Situação<select className="field" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}>
            <option value="all">Todas as situações</option><option value="active">Conta ativa</option><option value="blocked">Bloqueados</option>
            <option value="open">Recebimento ativo</option><option value="closed">Recebimento pausado</option>
          </select></label>
        </div>
      </Panel>

      {loadError && <ErrorState description={loadError} retry={() => void load()} />}
      {message && <p aria-live="polite" className="mf-card px-4 py-3 text-sm font-semibold text-text-primary">{message}</p>}
      {loading ? <LoadingState label="Carregando estabelecimentos" /> : !loadError && <>
        <div className="grid gap-3 mf-metric-grid">
          <MetricCard label="Estabelecimentos" value={adminCount(filtered.length)} icon={<Building2 size={19} />} />
          <MetricCard label="Recebimento ativo" value={adminCount(filtered.filter(item => item.open && !item.blocked).length)} icon={<CircleCheck size={19} />} />
          <MetricCard label="Pausados" value={adminCount(filtered.filter(item => !item.open && !item.blocked).length)} icon={<CircleMinus size={19} />} />
          <MetricCard label="Bloqueados" value={adminCount(filtered.filter(item => item.blocked).length)} icon={<CircleX size={19} />} />
          <MetricCard label="Novos cadastros" value={adminCount(newStores)} icon={<Plus size={19} />} detail="Mês atual" />
        </div>
        <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
          <ChartCard title="Cadastros nos últimos seis meses" data={storeGrowth(filtered)} variant="line" format={adminCount} />
          <ChartCard title="Lojas por cidade" data={storeDistribution(filtered, item => storeLocation(item) || 'Sem cidade')} format={adminCount} />
          <ChartCard title="Lojas por segmento" data={storeDistribution(filtered, storeType)} format={adminCount} />
        </div>
        <Panel title="Diretório de lojas">
          <ul className="divide-y divide-border" aria-label="Estabelecimentos cadastrados">
            {visible.map(item => {
              const users = storeUsers[item._id] ?? [];
              return <li key={item._id} className="py-4 first:pt-0 last:pb-0">
                <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] lg:items-center">
                  <div className="flex min-w-0 items-start gap-3">
                    {item.logoUrl ? <img src={item.logoUrl} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-lg border border-border object-cover" /> :
                      <span className="mf-icon-box"><Store size={18} aria-hidden="true" /></span>}
                    <div className="min-w-0">
                      <h3 className="break-words font-bold text-text-primary">{item.tradeName || item.name}</h3>
                      <p className="break-words text-xs text-text-secondary">/{item.slug} · {storeType(item)}</p>
                      <p className="mt-1 text-xs text-text-secondary">{storeLocation(item) || 'Localização indisponível'}</p>
                    </div>
                  </div>
                  <div className="min-w-0 space-y-1">
                    <StatusBadge tone={item.blocked ? 'danger' : item.open ? 'success' : 'warning'}>{item.blocked ? 'Bloqueado' : item.open ? 'Recebimento ativo' : 'Recebimento pausado'}</StatusBadge>
                    <div><Link href={`/admin/cobrancas/mensalidades?restaurantId=${item._id}`} className="inline-flex">
                      {balances === null ? <StatusBadge>Mensalidade não consultada</StatusBadge> : balances[item._id]?.overdue ? <StatusBadge tone="danger">{balances[item._id].overdue} mensalidade(s) vencida(s) · {money(balances[item._id].overdueCents)}</StatusBadge> : balances[item._id]?.pending ? <StatusBadge tone="warning">{balances[item._id].pending} mensalidade(s) pendente(s)</StatusBadge> : <StatusBadge tone="success">Sem mensalidades pendentes</StatusBadge>}
                    </Link></div>
                    <p className="break-words text-xs text-text-secondary">{item.owner?.name ?? 'Sem lojista vinculado'} · {adminCount(item.employeeCount)} funcionários</p>
                    {item.owner?.email && <p className="break-all text-xs text-text-secondary">{item.owner.email}</p>}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/admin/restaurantes/${item._id}`} className="mf-button">Gerenciar <ArrowUpRight size={14} /></Link>
                    <details className="relative">
                      <summary className="mf-button cursor-pointer list-none" aria-label={`Ações para ${item.name}`}><Ellipsis size={18} /></summary>
                      <div className="mf-panel z-20 mt-2 grid gap-1 p-2 sm:absolute sm:right-0 sm:w-64">
                        <ActionButton disabled={loadingDetail} onClick={() => void edit(item)}>{item.owner ? 'Editar loja e lojista' : 'Editar loja'}</ActionButton>
                        {!item.owner && <ActionButton onClick={() => { setOwnerForm(blankUser); setModalError(''); setAddingOwner(item); }}>Criar lojista responsável</ActionButton>}
                        <ActionButton danger={!item.blocked} onClick={() => void toggle(item)}>{item.blocked ? 'Desbloquear' : 'Bloquear'}</ActionButton>
                        <ActionButton onClick={() => { setEmployeeForm(blankUser); setModalError(''); setAddingEmployee(item); }}>Adicionar funcionário</ActionButton>
                        <ActionButton onClick={() => void showUsers(item)}>{expanded === item._id ? 'Ocultar usuários' : 'Ver funcionários e usuários'}</ActionButton>
                      </div>
                    </details>
                  </div>
                </div>
                {expanded === item._id && (
                <div className="mt-5 rounded-[26px] border border-border bg-background/50 p-4 sm:p-5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h4 className="text-lg font-black tracking-tight text-text-primary">Usuários do estabelecimento</h4>
                      <p className="text-sm text-text-secondary">Gerencie lojista responsável e funcionários vinculados a esta loja.</p>
                    </div>
                    <span className="rounded-full bg-surface px-3 py-1 text-xs font-black uppercase tracking-[.14em] text-text-secondary shadow-sm">{users.length} {users.length === 1 ? 'usuário' : 'usuários'}</span>
                  </div>

                  <div className="mt-4 grid gap-3">
                    {users.length ? users.map((user) => (
                      <div key={user.id} className="rounded-[22px] border border-border bg-surface p-4 shadow-sm">
                        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <b className="text-base text-text-primary">{user.name}</b>
                              <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-[.14em] ${user.role === 'RESTAURANT_ADMIN' ? 'bg-primary/10 text-primary' : 'bg-accent/10 text-accent'}`}>{user.role === 'RESTAURANT_ADMIN' ? 'Lojista' : 'Funcionário'}</span>
                              <span className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-[.14em] ${user.active ? 'bg-success/10 text-success' : 'bg-background text-text-secondary'}`}>{user.active ? 'Ativo' : 'Inativo'}</span>
                            </div>
                            <p className="mt-1 break-all text-sm text-text-secondary">{user.email}</p>
                            {user.phone && <p className="mt-1 text-sm text-text-secondary">Telefone: {user.phone}</p>}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <ActionButton onClick={() => { setModalError(''); setUserEditForm({ ...blankUser, ...user }); setEditingUser({ restaurant: item, user }); }}>Editar</ActionButton>
                            {user.role === 'EMPLOYEE' && <ActionButton danger onClick={() => void deleteEmployee(item, user)}>Excluir</ActionButton>}
                          </div>
                        </div>
                      </div>
                    )) : (
                      <div className="rounded-[22px] border border-dashed border-border bg-surface p-6 text-center text-sm font-semibold text-text-secondary">Nenhum usuário encontrado para este estabelecimento.</div>
                    )}
                  </div>
                </div>
              )}
              </li>;
            })}
          </ul>
          {!filtered.length && <EmptyState title="Nenhum estabelecimento encontrado" description="Ajuste a pesquisa ou os filtros para encontrar a loja." />}
          <div className="mt-4"><Pagination page={currentPage} pages={pages} onPageChange={setPage} /></div>
        </Panel>
      </>}

      {addingOwner && (
        <Modal title="Criar lojista responsável" error={modalError} close={closeModals}>
          <form onSubmit={addOwner} onInvalid={invalid}>{userFields(ownerForm, setOwnerForm, false, true)}<Submit loading={submitting} idle="Criar lojista responsável" busy="Criando lojista..." /></form>
        </Modal>
      )}
      {addingEmployee && (
        <Modal title="Adicionar funcionário" error={modalError} close={closeModals}>
          <form onSubmit={addEmployee} onInvalid={invalid}>{userFields(employeeForm, setEmployeeForm)}<Submit loading={submitting} idle="Adicionar funcionário" busy="Adicionando..." /></form>
        </Modal>
      )}
      {editingUser && (
        <Modal title={`Editar ${editingUser.user.role === 'RESTAURANT_ADMIN' ? 'lojista' : 'funcionário'}`} error={modalError} close={closeModals}>
          <form onSubmit={updateUser} onInvalid={invalid}>{userFields(userEditForm, setUserEditForm, true, editingUser.user.role === 'RESTAURANT_ADMIN')}<Submit loading={submitting} idle="Salvar usuário" busy="Salvando..." /></form>
        </Modal>
      )}
    </section>
  );
}

function SectionCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="mf-card p-4 sm:p-5">
      <h3 className="text-lg font-black tracking-tight text-text-primary">{title}</h3>
      <p className="mt-1 text-sm leading-6 text-text-secondary">{description}</p>
      <div className="mt-5">{children}</div>
    </section>
  );
}

const storeCalendarDay = new Intl.DateTimeFormat('sv-SE', { timeZone: ADMIN_ANALYTICS_TIMEZONE, dateStyle: 'short' });
const storeLocation = (store: Restaurant) => [store.city, store.state].filter(Boolean).join(' / ');
const storeType = (store: Restaurant) => store.establishmentTypeName ?? legacyEstablishmentLabel(store.establishmentType);

function storeDistribution(stores: Restaurant[], label: (store: Restaurant) => string) {
  const counts = new Map<string, number>();
  for (const store of stores) {
    const value = label(store);
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 10);
}

function storeGrowth(stores: Restaurant[]) {
  const format = new Intl.DateTimeFormat('pt-BR', { month: 'short', year: '2-digit', timeZone: 'UTC' });
  const month = adminDateRange('THIS_MONTH').start;
  const base = new Date(month + 'T00:00:00Z');
  const counts = new Map<string, number>();
  for (const store of stores) {
    if (!store.createdAt) continue;
    const key = storeCalendarDay.format(new Date(store.createdAt)).slice(0, 7);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from({ length: 6 }, (_, index) => {
    const cursor = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + index - 5, 1));
    return { label: format.format(cursor), value: counts.get(cursor.toISOString().slice(0, 7)) ?? 0 };
  });
}

function Modal({ title, error, close, children }: { title: string; error: string; close: () => void; children: ReactNode }) {
  return <Dialog title={title} onClose={close} wide>
    {error && <div className="mb-4"><ErrorState description={error} /></div>}
    {children}
  </Dialog>;
}

function Submit({ loading, idle, busy }: { loading: boolean; idle: string; busy: string }) {
  return <button type="submit" disabled={loading} className="mf-button mf-button--primary mt-5">{loading ? busy : idle}</button>;
}

function ActionButton({ children, danger = false, disabled = false, onClick }: { children: string; danger?: boolean; disabled?: boolean; onClick: () => void }) {
  return <button type="button" disabled={disabled} onClick={onClick} className={`mf-button ${danger ? 'mf-button--danger' : ''}`}>{children}</button>;
}
