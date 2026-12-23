'use client';

import { Heart, ArrowRight, ArrowUp, CakeSlice, ChevronDown, Clock3, CupSoda, Image as ImageIcon, MapPin, Minus, Pizza, Plus, Sandwich, Search, ShoppingBag, Star, Truck, Utensils, X } from 'lucide-react';
import { FormEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { apiUrl } from '../lib/api';
import { paymentMethodLabel } from '../lib/payment-methods';
import { getCustomerSession } from '../lib/auth';
import { useAuth } from './AuthProvider';
import { UserMenu } from './auth/UserMenu';
import { CustomerAuthForm } from './auth/CustomerAuthForm';
import { canOfferDelivery, CheckoutAddressDefaults, selectDeliveryAddress, type CheckoutAddressDraft, type SavedDeliveryAddress } from '../lib/fulfillment';
import { legacyEstablishmentLabel } from '../lib/public-restaurants';
import Link from 'next/link';
import { BrandLogo } from './BrandLogo';
import { DevelopmentFeeRow } from './DevelopmentFeeRow';
import { isCheckoutQuote, parseCashTenderedCents, updatedCheckoutQuote, type CheckoutQuote } from '../lib/checkout-pricing';
import { formatDevelopmentFee as moneyCents } from '../lib/development-fee';
import { RequestSequencer } from '../lib/request-sequencer';
import { BackgroundRefresh } from '../lib/background-refresh';
import { isOutsideDialog, openModal } from '../lib/modal-lifecycle';
import { authenticatedCheckoutRequest, checkoutAccountIssue, confirmedTrackingUrl, isCheckoutRejection, readCheckoutAttempt, writeCheckoutAttempt, type CheckoutAccountIssue, type CheckoutAttempt } from '../lib/checkout-attempt';
import { addonAmount, menuAddonKey, menuAddonLabels, menuAddonPrice as addonPrice, restoreMenuAddons, type MenuAddonGroup as AddonGroup, type MenuAddonSelection } from '../lib/menu-addons';

type Category = { _id: string; name: string };
type Product = { _id: string; name: string; description?: string; imageUrl?: string; price: number; promotionalPrice?: number; categoryId?: string | { _id?: string }; available?: boolean; featured?: boolean; addonGroups?: AddonGroup[] };
type Restaurant = { _id:string;name:string;tradeName?:string;description?:string;bannerUrl?:string;bannerDesktopUrl?:string;bannerMobileUrl?:string;logoUrl?:string;establishmentType?:string;establishmentTypeName?:string;city?:string;state?:string;timezone:string;address?:string;mapUrl?:string;orderWhatsapp?:string;pickupInstructions?:string;pickupEnabled:boolean;deliveryEnabled:boolean;deliveryAvailable:boolean;deliveryUnavailableReason?:string;minimumOrderCents:number;customerServiceFeeCents:number;developmentFeeCents?:number;businessHours:Array<{dayOfWeek:number;isOpen:boolean;periods:Array<{openTime:string;closeTime:string}>}>;openingStatus:{status:'OPEN'|'CLOSED'|'UNCONFIGURED';isOpen:boolean|null};acceptingOrders:boolean;canAcceptOrdersNow:boolean;deliveryZones:Array<{_id:string;name:string;coverageType?:'ALL'|'SPECIFIC';fee:number;feeCents?:number;active?:boolean}>;paymentMethods:Array<{_id:string;name:string;method:string;active?:boolean}> };
type CartItem = Product & { quantity: number; addons: MenuAddonSelection[]; observation: string };
type StoredCartItem = { productId: string; quantity: number; addons?: MenuAddonSelection[]; addonNames?: string[]; observation?: string };
type CheckoutItem = { productId: string; quantity: number; observation?: string; addons: MenuAddonSelection[] };
type TableQrContext = { tableName: string; sessionId: string | null; requiresApproval: boolean };
type QuoteInput = { fulfillment: 'PICKUP' | 'DELIVERY'; deliveryZoneId?: string; couponCode?: string; items: CheckoutItem[] };
type QuoteState = { input: QuoteInput; quote: CheckoutQuote; changed?: boolean } | { input: QuoteInput; error: string };
type CashChangeDraft = { needsChange: boolean; tendered: string };
const noCashChange: CashChangeDraft = { needsChange: false, tendered: '' };

const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const entityId = (value: Product['categoryId']) => typeof value === 'string' ? value : value?._id;


const weekDayNames = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

function timeToMinutes(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function zonedClock(now: Date, timezone: string) {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    const year = Number(values.year);
    const month = Number(values.month);
    const day = Number(values.day);
    const hour = Number(values.hour);
    const minute = Number(values.minute);
    return {
      dayOfWeek: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
      minuteOfDay: hour * 60 + minute,
    };
  } catch {
    return zonedClock(now, 'America/Sao_Paulo');
  }
}

function nextOpeningText(restaurant: Restaurant, now = new Date()) {
  if (restaurant.openingStatus.status !== 'CLOSED' || !restaurant.businessHours.length) return null;
  const current = zonedClock(now, restaurant.timezone);
  for (let offset = 0; offset <= 7; offset += 1) {
    const dayOfWeek = (current.dayOfWeek + offset) % 7;
    const day = restaurant.businessHours.find((item) => item.dayOfWeek === dayOfWeek);
    if (!day?.isOpen || !day.periods?.length) continue;
    const openings = day.periods
      .map((period) => ({ label: period.openTime, minutes: timeToMinutes(period.openTime) }))
      .filter((period): period is { label: string; minutes: number } => period.minutes !== null)
      .sort((a, b) => a.minutes - b.minutes);
    const next = openings.find((period) => offset > 0 || period.minutes > current.minuteOfDay);
    if (!next) continue;
    if (offset === 0) return `Abre hoje às ${next.label}`;
    if (offset === 1) return `Abre amanhã às ${next.label}`;
    return `Abre ${weekDayNames[dayOfWeek]} às ${next.label}`;
  }
  return null;
}


export function Menu({ slug, tableQrToken }: { slug: string; tableQrToken?: string }) {
  const { customerUser: user, customerLoading, logoutCustomer: logout } = useAuth();
  const [restaurant, setRestaurant] = useState<Restaurant>();
  const [tableQr, setTableQr] = useState<TableQrContext>();
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [checkout, setCheckout] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product>();
  const [selectedAddons, setSelectedAddons] = useState<MenuAddonSelection[]>([]);
  const [selectedObservation, setSelectedObservation] = useState('');
  const [hydratedCartKey, setHydratedCartKey] = useState('');
  const [message, setMessage] = useState<string>();
  const [fulfillment, setFulfillment] = useState<'PICKUP' | 'DELIVERY'>('PICKUP');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [pendingAttempt, setPendingAttempt] = useState<CheckoutAttempt>();
  const [checkoutKeyConflict, setCheckoutKeyConflict] = useState(false);
  const [accountNotice, setAccountNotice] = useState('');
  const [tableConfirmation, setTableConfirmation] = useState<{ orderNumber: string; status: string }>();
  const [pricingRevision, setPricingRevision] = useState(0);
  const [menuQuery, setMenuQuery] = useState('');
  const favoriteKey='menu-flow.favorites.'+(user?.id??'guest')+'.'+slug;
  const [favorites,saveFavorites]=useState<string[]>([]);
  const [onlyFavorites,filterFavorites]=useState(false);
  useEffect(()=>{
    filterFavorites(false);
    try{
      const values=JSON.parse(localStorage.getItem(favoriteKey)??'[]');
      saveFavorites(Array.isArray(values)?values.filter(id=>typeof id==='string'):[]);
    }catch{saveFavorites([])}
  },[favoriteKey]);
  function favorite(id:string){
    const next=favorites.includes(id)?favorites.filter(value=>value!==id):[...favorites,id];
    saveFavorites(next);
    try{localStorage.setItem(favoriteKey,JSON.stringify(next))}
    catch{setMessage('O navegador não permitiu salvar os favoritos neste dispositivo.')}
  }
  const menuScope = tableQrToken ? `${slug}:mesa:${tableQrToken}` : slug;
  const cartPrefix = `menu-flow-cart:${menuScope}`;
  const cartKey = tableQrToken ? `${cartPrefix}:${tableQr?.sessionId ?? 'fechada'}` : cartPrefix;
  const attemptKey = `menu-flow-checkout-attempt:${menuScope}`;

  useEffect(() => {
    const controller = new AbortController();
    const options = { cache: 'no-store', signal: controller.signal } as const;
    void (async () => {
      try {
        const response = await fetch(apiUrl(`/restaurants/${slug}`), options);
        if (!response.ok) throw new Error('Estabelecimento não encontrado');
        const data = await response.json() as Restaurant;
        let storedCartKey = cartPrefix;
        if (tableQrToken) {
          const qrResponse = await fetch(apiUrl(`/restaurants/${data._id}/table-qr/${encodeURIComponent(tableQrToken)}`), options);
          if (!qrResponse.ok) throw new Error('O cardápio por QR não está disponível para esta mesa.');
          const context = await qrResponse.json() as TableQrContext;
          if (controller.signal.aborted) return;
          setTableQr(context);
          storedCartKey = `${cartPrefix}:${context.sessionId ?? 'fechada'}`;
        }
        if (controller.signal.aborted) return;
        setRestaurant(data);
        const attempt = readCheckoutAttempt(attemptKey);
        if (attempt?.restaurantId === data._id) setPendingAttempt(attempt);
        setFulfillment(canOfferDelivery(data) ? 'DELIVERY' : 'PICKUP');
        const menuResponse = await fetch(apiUrl(`/restaurants/${data._id}/menu`), options);
        if (!menuResponse.ok) throw new Error('Não foi possível carregar o cardápio');
        const result = await menuResponse.json() as { categories: Category[]; products: Product[] };
        if (controller.signal.aborted) return;
        setCategories(result.categories);
        setProducts(result.products);
        try {
          const stored = JSON.parse(sessionStorage.getItem(storedCartKey) ?? '[]') as StoredCartItem[];
          const restored = stored.flatMap((item) => {
            const product = result.products.find((candidate) => candidate._id === item.productId);
            if (!product || product.available===false || !Number.isInteger(item.quantity) || item.quantity < 1) return [];
            const addons = restoreMenuAddons(product.addonGroups ?? [], item.addons ?? item.addonNames ?? []);
            return addons ? [{ ...product, quantity: item.quantity, addons, observation: typeof item.observation === 'string' ? item.observation.slice(0, 500) : '' }] : [];
          });
          setCart(restored);
          if (restored.length < stored.length) setMessage('Alguns itens do carrinho mudaram. Selecione esses itens e seus adicionais novamente.');
        } catch {
          try { sessionStorage.removeItem(storedCartKey); } catch {}
          setCart([]);
        } finally {
          setHydratedCartKey(storedCartKey);
        }
      } catch (error) {
        if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : 'Erro ao carregar cardápio');
      }
    })();
    return () => controller.abort();
  }, [slug, cartPrefix, attemptKey, tableQrToken]);

  const restaurantId = restaurant?._id;
  useEffect(() => {
    if (!restaurantId || tableQrToken) return;
    const refresh = new BackgroundRefresh();
    const timer = window.setInterval(() => {
      void refresh.run(slug, async ({ signal, isCurrent }) => {
        const response = await fetch(apiUrl(`/restaurants/${slug}`), {
          cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
        });
        if (!response.ok) return;
        const info = await response.json() as Restaurant;
        if (isCurrent() && info._id === restaurantId) setRestaurant(info);
      }).catch(() => undefined);
    }, 60_000);
    return () => {
      window.clearInterval(timer);
      refresh.cancel();
    };
  }, [restaurantId, slug, tableQrToken]);

  useEffect(() => {
    if (hydratedCartKey !== cartKey) return;
    try {
      if (cart.length === 0) sessionStorage.removeItem(cartKey);
      else sessionStorage.setItem(cartKey, JSON.stringify(cart.map(({ _id, quantity, addons, observation }) => ({ productId: _id, quantity, addons, observation }))));
    } catch { /* O carrinho ainda pode ser usado durante a visita. */ }
  }, [cart, cartKey, hydratedCartKey]);

  const openCheckout = () => {
    setMessage(undefined);
    if (tableQrToken && !tableQr?.sessionId) return;
    if (!pendingAttempt) setPricingRevision(0);
    if (!pendingAttempt && !tableQrToken && restaurant) setFulfillment(canOfferDelivery(restaurant) ? 'DELIVERY' : 'PICKUP');
    setCheckout(true);
  };

  function currentCustomerSession() {
    const session = getCustomerSession();
    // A session changed in another tab must be explicitly reflected in this
    // checkout before its account can be used to submit the current cart.
    return session?.user.id === user?.id && user?.role === 'CUSTOMER' ? session : null;
  }

  const subtotal = useMemo(() => cart.reduce((total, item) => total + ((item.promotionalPrice ?? item.price) + addonPrice(item, item.addons)) * item.quantity, 0), [cart]);
  const checkoutItems = useMemo(() => cart.map(({ _id, quantity, addons, observation }) =>
    ({ productId: _id, quantity, addons, observation: observation || undefined })), [cart]);
  const visibleCategories = useMemo(() => {
    const categoryIds = new Set(categories.map((category) => category._id));
    const sections = categories.flatMap((category) => {
      const categoryProducts = products.filter((product) => entityId(product.categoryId) === category._id);
      return categoryProducts.length ? [{ ...category, products: categoryProducts }] : [];
    });
    const uncategorizedProducts = products.filter((product) => { const id = entityId(product.categoryId); return !id || !categoryIds.has(id); });
    return uncategorizedProducts.length
      ? [...sections, { _id: 'outros', name: 'Outros', products: uncategorizedProducts }]
      : sections;
  }, [categories, products]);
  const filteredCategories = useMemo(() => {
    const query = menuQuery.trim().toLocaleLowerCase('pt-BR');
    if (!query&&!onlyFavorites) return visibleCategories;
    return visibleCategories.flatMap((category) => {
      const categoryMatches = category.name.toLocaleLowerCase('pt-BR').includes(query);
      const categoryProducts = category.products.filter(product=>(!onlyFavorites||favorites.includes(product._id))&&
        (categoryMatches||product.name.toLocaleLowerCase('pt-BR').includes(query)||product.description?.toLocaleLowerCase('pt-BR').includes(query)));
      return categoryProducts.length ? [{ ...category, products: categoryProducts }] : [];
    });
  }, [menuQuery, visibleCategories,onlyFavorites,favorites]);
  const itemCount = cart.reduce((total, item) => total + item.quantity, 0);
  const add = (product: Product, addons: MenuAddonSelection[] = [], observation = '') => setCart((items) => {
    const normalizedObservation = observation.trim().slice(0, 500);
    const addonKey = menuAddonKey(addons);
    const found = items.find((item) => item._id === product._id && menuAddonKey(item.addons) === addonKey && item.observation === normalizedObservation);
    return found ? items.map((item) => item === found ? { ...item, quantity: item.quantity + 1 } : item) : [...items, { ...product, addons, observation: normalizedObservation, quantity: 1 }];
  });
  const setQuantity = (item: CartItem, quantity: number) => setCart((items) => quantity < 1 ? items.filter((current) => current !== item) : items.map((current) => current === item ? { ...current, quantity } : current));
  const toggleAddon = (group: AddonGroup, addonId: string) => setSelectedAddons((selections) => {
    const selected = selections.find((addon) => addon.groupId === group._id && addon.addonId === addonId);
    if (selected) return selections.filter(addon => addon !== selected);
    const max = group.max ?? 1;
    if (max <= 0) return selections;
    const inGroup = selections.filter(addon => addon.groupId === group._id);
    const newSelection = { groupId: group._id, addonId };
    if (inGroup.length >= max) return [...selections.filter((addon) => addon.groupId !== group._id), newSelection];
    return [...selections, newSelection];
  });
  const canAddSelectedProduct = !selectedProduct || (selectedProduct.addonGroups ?? []).every((group) => {
    const count = selectedAddons.filter(addon => addon.groupId === group._id).length;
    return count >= Math.max(group.required ? 1 : 0, group.min ?? 0) && count <= (group.max ?? 1);
  });

  async function submit(event: FormEvent<HTMLFormElement>, quote: CheckoutQuote) {
    event.preventDefault();
    if (!restaurant || !checkoutItems?.length || submittingRef.current) return;
    if (pendingAttempt) return sendAttempt(pendingAttempt);
    const customerSession = currentCustomerSession();
    if (!customerSession || customerLoading) {
      setAccountNotice('Entre na sua conta ou crie uma para finalizar. Sua sacola está salva.');
      return;
    }
    const form = new FormData(event.currentTarget);
    const payload = {
      customerName: form.get('name'), phone: form.get('phone'), fulfillment,
      paymentMethod: form.get('paymentMethod'),
      deliveryZoneId: fulfillment === 'DELIVERY' ? form.get('deliveryZoneId') : undefined,
      address: fulfillment === 'DELIVERY' ? { zipCode: form.get('zipCode'), street: form.get('street'), number: form.get('number'), complement: form.get('complement'), neighborhood: form.get('neighborhood'), city: form.get('city'), state: form.get('state'), reference: form.get('reference') } : undefined,
      needsChange: form.get('needsChange') === 'yes',
      changeForCents: form.get('needsChange') === 'yes' ? parseCashTenderedCents(String(form.get('changeFor'))) : undefined,
      couponCode: String(form.get('couponCode') || '') || undefined,
      items: checkoutItems,
    };
    const attempt: CheckoutAttempt = {
      key: crypto.randomUUID(),
      restaurantId: restaurant._id,
      customerId: customerSession.user.id,
      body: JSON.stringify({
        ...payload,
        confirmedPricing: { developmentFeeCents: quote.developmentFeeCents, totalCents: quote.totalCents },
      }),
    };
    return sendAttempt(attempt);
  }

  async function sendAttempt(attempt: CheckoutAttempt) {
    if (!restaurant || restaurant._id !== attempt.restaurantId || submittingRef.current) return;
    const customerSession = currentCustomerSession();
    const issue = checkoutAccountIssue(attempt, customerSession);
    if (issue || !customerSession || customerLoading) {
      setCheckout(true);
      setMessage(undefined);
      setAccountNotice(issue === 'LEGACY_ATTEMPT' ? '' : 'Entre na mesma conta para retomar a confirmação do pedido.');
      return;
    }
    submittingRef.current = true;
    setMessage(undefined);
    setSubmitting(true);
    setPendingAttempt(attempt);
    setCheckoutKeyConflict(false);
    writeCheckoutAttempt(attemptKey, attempt);
    try {
      const restaurantPath = `/restaurants/${attempt.restaurantId}`;
      const path = tableQrToken ? `${restaurantPath}/table-qr/${encodeURIComponent(tableQrToken)}/orders` : `${restaurantPath}/orders`;
      const response = await fetch(apiUrl(path), authenticatedCheckoutRequest(attempt, customerSession));
      const result: unknown = await response.json().catch(() => null);
      if (getCustomerSession()?.accessToken !== customerSession.accessToken) {
        setCheckout(true);
        setAccountNotice('Sua conta mudou durante a confirmação. Entre na mesma conta para conferir o resultado.');
        return;
      }
      if (response.status === 401) {
        logout();
        setCheckout(true);
        setAccountNotice('Sua sessão expirou. Entre novamente na mesma conta para retomar este pedido. Sua sacola e os dados preenchidos estão salvos.');
        return;
      }
      if (!response.ok) {
        const data = result as { message?: string | string[]; code?: string } | null;
        if (response.status === 409 && data?.code === 'CHECKOUT_KEY_CONFLICT') {
          setCheckoutKeyConflict(true);
          setCheckout(true);
          setMessage('Esta confirmação já foi usada. Consulte os seus pedidos ou fale com o estabelecimento antes de tentar novamente.');
          return;
        }
        if (isCheckoutRejection(response.status)) {
          setPendingAttempt(undefined);
          writeCheckoutAttempt(attemptKey);
          if (tableQrToken) setCheckout(false);
        } else {
          setCheckout(true);
          setMessage('A confirmação ainda está pendente. Retome o pedido para verificar o resultado.');
          return;
        }
        const latest = updatedCheckoutQuote(response.status, data);
        if (latest) {
          // Recovery is initiated outside the form as well. Invalidate its
          // displayed quote before another confirmation can be submitted.
          setPricingRevision(revision => revision + 1);
          if (!checkout) {
            setCheckout(true);
            setMessage('O total mudou. Confira o resumo e confirme o pedido novamente.');
          }
          return latest;
        }
        setMessage(Array.isArray(data?.message) ? data.message[0] : data?.message ?? 'Não foi possível enviar o pedido');
        return;
      }
      const order = result as { orderNumber?: string; status?: string; trackingUrl?: string } | null;
      const trackingUrl = typeof order?.orderNumber === 'string' ? confirmedTrackingUrl(order.orderNumber, order.trackingUrl) : undefined;
      if (!order || typeof order.orderNumber !== 'string' || !order.orderNumber || (tableQrToken ? typeof order.status !== 'string' || !order.status : !trackingUrl))
        throw new Error('Confirmação inválida.');
      setCart([]);
      setCheckout(false);
      try {
        sessionStorage.removeItem(cartKey);
      } catch { /* A confirmação independe do armazenamento do navegador. */ }
      writeCheckoutAttempt(attemptKey);
      setPendingAttempt(undefined);
      if (tableQrToken) {
        setTableConfirmation({ orderNumber: order.orderNumber, status: order.status! });
        return;
      }
      window.location.assign(trackingUrl!);
    } catch {
      setCheckout(true);
      setMessage('A confirmação ainda está pendente. Retome o pedido para verificar o resultado.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  function submitTableOrder() {
    if (!restaurant || !tableQr?.sessionId || !checkoutItems.length || submittingRef.current) return;
    if (pendingAttempt) return void sendAttempt(pendingAttempt);
    const customerSession = currentCustomerSession();
    if (!customerSession || customerLoading) {
      setAccountNotice('Entre na sua conta ou crie uma para enviar o pedido. Sua sacola está salva.');
      return;
    }
    void sendAttempt({
      key: crypto.randomUUID(),
      restaurantId: restaurant._id,
      customerId: customerSession.user.id,
      body: JSON.stringify({
        sessionId: tableQr.sessionId,
        items: checkoutItems,
        confirmedSubtotalCents: Math.round(subtotal * 100),
      }),
    });
  }

  function releasePendingAttempt() {
    if (submittingRef.current) return;
    if (!window.confirm('Antes de continuar, confira Meus pedidos ou consulte o estabelecimento. Você verificou que esta confirmação anterior não gerou um pedido e quer iniciar uma nova?')) return;
    setPendingAttempt(undefined);
    setCheckoutKeyConflict(false);
    writeCheckoutAttempt(attemptKey);
    setMessage(undefined);
    setAccountNotice('');
  }

  if (message && !restaurant) return <StatePage error message={message} />;
  if (!restaurant) return <StatePage message="Carregando cardápio…" />;
  const developmentFeeCents = tableQrToken ? 0 : restaurant.developmentFeeCents ?? 0;
  const menuLoading = hydratedCartKey !== cartKey && !message;
  const accountIssue = checkoutAccountIssue(pendingAttempt, currentCustomerSession());
  const checkoutBlocked = customerLoading || Boolean(accountIssue) || Boolean(pendingAttempt);
  const accountStep = <CheckoutAccountStep loading={customerLoading} issue={accountIssue} pendingAttempt={pendingAttempt} conflict={checkoutKeyConflict} notice={accountNotice} submitting={submitting} onAuthenticated={() => { setAccountNotice(''); setMessage(undefined); }} resume={() => { if (pendingAttempt) void sendAttempt(pendingAttempt); }} release={releasePendingAttempt} />;

  return (
    <main className={`mf-public-menu min-h-screen bg-background text-text-primary ${cart.length ? 'pb-0 lg:pb-14' : 'pb-12'}`}>
      {message && <div role="status" className="fixed inset-x-4 top-4 z-[80] mx-auto max-w-md rounded-xl border border-danger/25 bg-surface px-4 py-3 text-sm font-semibold text-danger shadow-soft sm:left-auto sm:right-6">{message}</div>}
      <MenuHeader restaurant={restaurant} slug={slug} tableQr={tableQr} tableQrToken={tableQrToken} />

      <div className="mx-auto w-full max-w-[1440px] px-4 pb-6 pt-5 sm:px-6 lg:px-8 lg:pt-8">
        {tableQr && <div className="mb-4 rounded-xl border border-border bg-surface p-4">
          <h2 className="font-bold">{tableQr.tableName}</h2>
          <p className="text-sm text-text-secondary">{tableQr.sessionId
            ? tableQr.requiresApproval ? 'A equipe aprova o pedido antes de iniciar o preparo.' : 'O pedido será lançado na comanda da mesa.'
            : 'Chame a equipe para abrir a comanda e atualize esta página.'}</p>
          {!tableQr.sessionId && <button type="button" className="mt-2 text-sm font-semibold underline" onClick={() => window.location.reload()}>Atualizar comanda</button>}
        </div>}
        {tableConfirmation && <section className="mb-4 rounded-xl border border-success/30 bg-surface p-4" role="status">
          <h2 className="font-bold">Pedido #{tableConfirmation.orderNumber}</h2>
          <p className="mt-1 text-sm text-text-secondary">{tableConfirmation.status === 'PENDING_TABLE_APPROVAL'
            ? 'Enviado para aprovação da equipe.'
            : ['CANCELLED', 'REJECTED'].includes(tableConfirmation.status) ? 'Cancelado pela equipe.' : 'Confirmado na sua comanda.'}</p>
          <Link href="/cliente/pedidos" className="mt-3 inline-flex min-h-10 items-center gap-2 font-semibold text-success hover:underline">Meus pedidos <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
        </section>}
        {pendingAttempt && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
          <p className="text-sm font-semibold">{checkoutKeyConflict ? 'Confirmação anterior: verifique com o estabelecimento se o pedido já foi registrado.' : 'Você tem um pedido com confirmação pendente.'}</p>
          <button type="button" className="mf-primary-button" disabled={submitting} onClick={() => void sendAttempt(pendingAttempt)}>
            {submitting ? 'Verificando…' : 'Retomar confirmação'}
          </button>
          {(checkoutKeyConflict || accountIssue === 'LEGACY_ATTEMPT') && <button type="button" className="mf-button" disabled={submitting} onClick={releasePendingAttempt}>Já conferi: iniciar nova confirmação</button>}
        </div>}
        <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_320px] xl:gap-8 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Cardápio</h2>
              {products.length > 0 && <p className="text-sm text-text-secondary">{products.length} {products.length === 1 ? 'opção' : 'opções'}</p>}
            </div>

            {menuLoading ? (
              <div role="status" aria-label="Carregando produtos" className="grid gap-3 xl:grid-cols-2">
                {[1, 2].map((item) => <div key={item} className="mf-card h-36 animate-pulse bg-surface" />)}
              </div>
            ) : products.length === 0 ? (
              <EmptyMenu />
            ) : (
              <>
                <div className="sticky top-0 z-30 -mx-4 border-y border-border bg-surface px-4 py-3 sm:mx-0 sm:rounded-2xl sm:border sm:px-4">
                  <label className="relative block">
                    <span className="sr-only">Buscar no cardápio</span>
                    <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-text-secondary" />
                    <input type="search" value={menuQuery} onChange={(event) => setMenuQuery(event.target.value)} placeholder="Buscar no cardápio" className="field !mt-0 !pl-11" />
                  </label>
                  {(filteredCategories.length > 0 || onlyFavorites) && (
                    <nav aria-label="Categorias" className="scrollbar-none mt-3 flex min-w-0 gap-2 overflow-x-auto pb-1">
                      <button type="button" className="mf-button shrink-0" aria-pressed={onlyFavorites} onClick={()=>filterFavorites(v=>!v)}><Heart size={16} fill={onlyFavorites?'currentColor':'none'}/>{onlyFavorites?'Mostrar todos':'Favoritos'}</button>
                      {filteredCategories.map((category) => (
                        <a key={category._id} href={`#${category._id}`} className="inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-border bg-background px-3 text-sm font-semibold text-text-primary hover:border-success hover:bg-success/10">
                          <CategoryIcon name={category.name} />
                          {category.name}
                        </a>
                      ))}
                    </nav>
                  )}
                </div>

                {filteredCategories.length === 0 ? (
                  <div className="mf-card mt-5 flex flex-col items-center px-5 py-12 text-center">
                    <Search aria-hidden="true" className="h-7 w-7 text-success" />
                    <h3 className="mt-4 text-lg font-bold">Nenhum produto encontrado</h3>
                    <p className="mt-1 text-sm text-text-secondary">Busque por outro nome ou categoria.</p>
                    <button type="button" onClick={() => {setMenuQuery('');filterFavorites(false)}} className="mt-4 min-h-11 rounded-xl border border-border px-4 text-sm font-semibold">Limpar busca</button>
                  </div>
                ) : filteredCategories.map((category) => (
                  <section id={category._id} key={category._id} className="scroll-mt-32 pt-6 sm:pt-8">
                    <header className="mb-3 flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-success/10 text-success"><CategoryIcon name={category.name} /></span>
                        <h3 className="break-words text-lg font-extrabold tracking-tight sm:text-xl">{category.name}</h3>
                      </div>
                      <a href="#topo-cardapio" className="hidden shrink-0 items-center gap-1 text-xs font-semibold text-text-secondary hover:text-success sm:inline-flex">Topo <ArrowUp aria-hidden="true" className="h-3.5 w-3.5" /></a>
                    </header>
                    <div className="grid gap-3 xl:grid-cols-2">
                      {category.products.map((product) => (
                        <ProductCard key={product._id} product={product} liked={favorites.includes(product._id)} favorite={()=>favorite(product._id)} open={tableQr ? Boolean(tableQr.sessionId) : restaurant.canAcceptOrdersNow} add={() => { setSelectedProduct(product); setSelectedAddons([]); setSelectedObservation(''); }} />
                      ))}
                    </div>
                  </section>
                ))}
              </>
            )}
          </div>

          <aside className="hidden lg:block">
            <div className="sticky top-5">
              <CartPanel cart={cart} subtotal={subtotal} developmentFeeCents={developmentFeeCents} addonPrice={addonPrice} setQuantity={setQuantity} checkout={openCheckout} />
            </div>
          </aside>
        </div>
      </div>

      {selectedProduct && <ProductModal product={selectedProduct} selected={selectedAddons} observation={selectedObservation} setObservation={setSelectedObservation} toggle={toggleAddon} close={() => { setSelectedProduct(undefined); setSelectedObservation(''); }} canAdd={canAddSelectedProduct} total={(selectedProduct.promotionalPrice ?? selectedProduct.price) + addonPrice(selectedProduct, selectedAddons)} confirm={() => { add(selectedProduct, selectedAddons, selectedObservation); setSelectedProduct(undefined); setSelectedObservation(''); }} />}
      {cart.length > 0 && <MobileCartBar count={itemCount} subtotal={subtotal} developmentFeeCents={developmentFeeCents} open={openCheckout} />}
      {checkout && tableQr && <ModalFrame label={`Pedido de ${tableQr.tableName}`} close={() => { if (!submittingRef.current) setCheckout(false); }}>
        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-extrabold">Pedido de {tableQr.tableName}</h2>
            <button type="button" onClick={() => setCheckout(false)} disabled={submitting} aria-label="Fechar pedido"><X className="h-5 w-5" /></button>
          </div>
          {accountStep}
          <div hidden={checkoutBlocked}>
          {user && <p className="mb-3 text-sm text-text-secondary">Pedido vinculado à conta de <b className="text-text-primary">{user.name}</b>.</p>}
          {cart.map(item => <CartRow key={`${item._id}-${menuAddonKey(item.addons)}-${item.observation}`} item={item} addonPrice={addonPrice} setQuantity={setQuantity} />)}
          <p className="flex justify-between gap-3 text-sm font-bold"><span>Subtotal dos itens</span><span>{money(subtotal)}</span></p>
          <button type="button" className="w-full rounded-xl bg-lime px-4 py-3 font-extrabold text-[#0F141A] disabled:opacity-45" disabled={submitting || !cart.length} onClick={submitTableOrder}>
            {submitting ? 'Enviando…' : tableQr.requiresApproval ? 'Enviar para aprovação' : 'Enviar pedido'}
          </button>
          </div>
        </div>
      </ModalFrame>}
      {checkout && !tableQrToken && <CheckoutModal restaurant={restaurant} cart={cart} checkoutItems={checkoutItems} subtotal={subtotal} addonPrice={addonPrice} setQuantity={setQuantity} close={() => { if (!submittingRef.current) setCheckout(false); }} submit={submit} fulfillment={fulfillment} setFulfillment={setFulfillment} customer={user?.role === 'CUSTOMER' ? user : undefined} submitting={submitting} accountStep={accountStep} accountBlocked={checkoutBlocked} pricingRevision={pricingRevision} />}
    </main>
  );
}

function CheckoutAccountStep({ loading, issue, pendingAttempt, conflict, notice, submitting, onAuthenticated, resume, release }: {
  loading: boolean; issue?: CheckoutAccountIssue; pendingAttempt?: CheckoutAttempt; conflict: boolean; notice: string; submitting: boolean;
  onAuthenticated: () => void; resume: () => void; release: () => void;
}) {
  if (loading) return <p role="status" className="p-4 text-center text-sm text-text-secondary">Conferindo sua conta…</p>;
  if (issue === 'LEGACY_ATTEMPT' || conflict) return (
    <section className="space-y-3 p-4 sm:p-6">
      <h3 className="text-lg font-bold">Confira a confirmação anterior</h3>
      <p className="text-sm text-text-secondary">{issue === 'LEGACY_ATTEMPT'
        ? 'Há uma confirmação antiga, iniciada sem conta, salva neste navegador. Confira com o estabelecimento se o pedido foi recebido antes de iniciar outra compra.'
        : 'Esta confirmação já foi usada. Consulte seus pedidos ou fale com o estabelecimento para verificar o resultado.'}</p>
      <div className="flex flex-wrap gap-2">
        <Link href="/cliente/pedidos" className="mf-button">Meus pedidos</Link>
        <button type="button" className="mf-button" disabled={submitting} onClick={release}>Já conferi: iniciar nova confirmação</button>
      </div>
    </section>
  );
  if (issue) return (
    <section className="mx-auto max-w-lg space-y-4 p-4 sm:p-6">
      <div>
        <h3 className="text-lg font-bold">{pendingAttempt ? 'Entre para retomar o pedido' : 'Entre ou crie sua conta'}</h3>
        <p className="mt-1 text-sm text-text-secondary">{notice || (pendingAttempt
          ? 'Use a mesma conta da confirmação anterior. Sua sacola e os dados do pedido estão salvos.'
          : 'Para finalizar seu pedido, entre na sua conta ou faça um cadastro. Sua sacola continua aqui.')}</p>
      </div>
      <CustomerAuthForm checkout expectedCustomerId={pendingAttempt?.customerId} onAuthenticated={onAuthenticated} />
    </section>
  );
  if (pendingAttempt) return (
    <section className="space-y-3 p-4 sm:p-6">
      <h3 className="text-lg font-bold">Confirmação do pedido</h3>
      <p role="status" className="text-sm text-text-secondary">{submitting ? 'Conferindo o registro do seu pedido…' : 'Os dados do seu pedido estão salvos. Retome a confirmação para conferir o resultado.'}</p>
      {notice && <p className="text-sm text-text-secondary">{notice}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="mf-button mf-button--primary" disabled={submitting} onClick={resume}>{submitting ? 'Verificando…' : 'Retomar confirmação'}</button>
        <Link href="/cliente/pedidos" className="mf-button">Meus pedidos</Link>
      </div>
    </section>
  );
  return null;
}

function MenuHeader({ restaurant, slug, tableQr, tableQrToken }: { restaurant: Restaurant; slug: string; tableQr?: TableQrContext; tableQrToken?: string }) {
  const name = restaurant.tradeName || restaurant.name;
  const location = [restaurant.city, restaurant.state].filter(Boolean).join(' - ');
  const establishmentLabel = restaurant.establishmentTypeName ?? legacyEstablishmentLabel(restaurant.establishmentType);
  const availability = restaurant.canAcceptOrdersNow ? 'Aberto agora' : restaurant.openingStatus.status === 'UNCONFIGURED' ? 'Horário não informado' : restaurant.openingStatus.status === 'OPEN' && !restaurant.acceptingOrders ? 'Pedidos pausados' : 'Fechado';
  const nextOpening = nextOpeningText(restaurant);
  const serviceLabel = tableQr ? 'Pedido na mesa' : restaurant.deliveryEnabled && restaurant.pickupEnabled ? 'Entrega e retirada' : restaurant.deliveryEnabled ? 'Entrega disponível' : 'Retirada no local';
  const desktopBanner = restaurant.bannerDesktopUrl || restaurant.bannerUrl || restaurant.bannerMobileUrl;
  const mobileBanner = restaurant.bannerMobileUrl || desktopBanner;

  return (
    <header id="topo-cardapio" className="mf-menu-header border-b border-border bg-surface">
      <div className="border-b border-border">
        <div className="mx-auto flex min-h-16 w-full max-w-[1440px] items-center justify-between gap-3 px-4 py-2 sm:px-6 lg:px-8">
          <Link href="/#explorar" aria-label="Explorar estabelecimentos no Menu Flow" className="flex shrink-0 items-center">
            <BrandLogo variant="wordmark" priority className="h-8 w-auto sm:h-9 [&_img]:h-full [&_img]:w-auto" />
          </Link>
          <UserMenu returnTo={tableQrToken ? `/${encodeURIComponent(slug)}/mesa/${encodeURIComponent(tableQrToken)}` : `/${encodeURIComponent(slug)}`} audience="customer" />
        </div>
      </div>

      {desktopBanner && (
        <div className="bg-sidebar">
          <picture className="mx-auto block h-40 max-w-[1440px] sm:h-56 lg:h-64">
            {mobileBanner && <source media="(max-width: 767px)" srcSet={mobileBanner} />}
            <img src={desktopBanner} alt={`Banner de ${name}`} className="h-full w-full object-contain" fetchPriority="high" />
          </picture>
        </div>
      )}

      <div className="mx-auto grid w-full max-w-[1440px] gap-5 px-4 py-5 sm:px-6 sm:py-7 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:px-8">
        <div className="min-w-0">
          <div className="flex min-w-0 items-start gap-3 sm:gap-5">
            {restaurant.logoUrl ? (
              <img src={restaurant.logoUrl} alt={`Logo de ${name}`} className="h-16 w-16 shrink-0 rounded-2xl border border-border bg-surface object-contain p-1 sm:h-20 sm:w-20" />
            ) : (
              <span aria-hidden="true" className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-sidebar text-2xl font-extrabold text-lime sm:h-20 sm:w-20">{name.charAt(0).toLocaleUpperCase('pt-BR')}</span>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-text-secondary">{establishmentLabel}</p>
              <h1 className="mt-1 break-words text-2xl font-extrabold leading-tight tracking-tight sm:text-4xl">{name}</h1>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5">
                <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${restaurant.canAcceptOrdersNow ? 'text-success' : 'text-danger'}`}>
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />{availability}
                </span>
                {nextOpening && <span className="text-xs text-text-secondary">{nextOpening}</span>}
              </div>
            </div>
          </div>

          {restaurant.description && <p className="mt-4 max-w-2xl text-sm leading-6 text-text-secondary">{restaurant.description}</p>}

          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-text-secondary">
            <span className="inline-flex items-center gap-2"><Truck aria-hidden="true" className="h-4 w-4 shrink-0 text-success" />{serviceLabel}</span>
            {(location || restaurant.address) && (
              <span className="inline-flex min-w-0 items-start gap-2"><MapPin aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-success" /><span className="break-words">{[restaurant.address, location].filter(Boolean).join(' · ')}</span></span>
            )}
          </div>
        </div>

        <details className="group rounded-xl border border-border bg-background px-4 text-text-primary">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold">
            <span className="inline-flex items-center gap-2"><Clock3 aria-hidden="true" className="h-4 w-4 text-success" />Horários de funcionamento</span>
            <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 text-text-secondary transition group-open:rotate-180" />
          </summary>
          <div className="space-y-2 border-t border-border pb-3 pt-3 text-sm">
            {restaurant.businessHours.length ? restaurant.businessHours.map((day) => (
              <p key={day.dayOfWeek} className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                <b className="capitalize">{weekDayNames[day.dayOfWeek]}</b>
                <span className="text-text-secondary">{day.isOpen ? day.periods.map((period) => `${period.openTime} – ${period.closeTime}`).join(' · ') : 'Fechado'}</span>
              </p>
            )) : <p className="text-text-secondary">Horários ainda não informados.</p>}
            <p className="pt-1 text-xs text-text-secondary">Fuso: {restaurant.timezone}</p>
          </div>
        </details>
      </div>
    </header>
  );
}

function CategoryIcon({ name }: { name: string }) {
  const normalized = name.toLocaleLowerCase('pt-BR');
  const Icon = /beb|refri|suco|drink/.test(normalized) ? CupSoda
    : /sobrem|doce|bolo|aça|acai/.test(normalized) ? CakeSlice
    : /lanche|burger|hamb|sandu/.test(normalized) ? Sandwich
    : /pizza/.test(normalized) ? Pizza : Utensils;
  return <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />;
}

function EmptyMenu() {
  return (
    <section className="mf-card flex flex-col items-center px-5 py-12 text-center">
      <Utensils aria-hidden="true" className="h-8 w-8 text-success" />
      <h3 className="mt-4 text-lg font-bold">Nenhum produto disponível</h3>
      <p className="mt-1 text-sm text-text-secondary">O cardápio deste estabelecimento ainda está vazio.</p>
    </section>
  );
}

function ProductCard({ product, open, add, liked, favorite }: { liked:boolean;favorite:()=>void;product: Product; open: boolean; add: () => void }) {
  const hasPromotion = product.promotionalPrice != null && product.promotionalPrice < product.price;
  return (
    <article className={`mf-card grid min-w-0 grid-cols-[minmax(0,1fr)_5.5rem] gap-3 p-3 sm:grid-cols-[minmax(0,1fr)_7rem] sm:p-4 ${product.featured ? 'border-success/40' : ''}`}>
      <div className="flex min-w-0 flex-col">
        <div className="mb-2 flex flex-wrap gap-1.5">
          <button type="button" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full bg-background text-text-primary" aria-label={'Favoritar '+product.name} aria-pressed={liked} onClick={favorite}><Heart size={19} fill={liked?'currentColor':'none'}/></button>
          {product.featured && <span className="inline-flex items-center gap-1 rounded-md bg-lime/35 px-2 py-1 text-[11px] font-bold text-text-primary"><Star aria-hidden="true" className="h-3 w-3" />Destaque</span>}
          {hasPromotion && <span className="rounded-md bg-success/10 px-2 py-1 text-[11px] font-bold text-success">Oferta</span>}
        </div>
        <h4 className="break-words text-base font-extrabold leading-tight sm:text-lg">{product.name}</h4>
        {product.description && <p className="mt-1 line-clamp-2 text-sm leading-5 text-text-secondary">{product.description}</p>}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 pt-3">
          <span className="inline-flex flex-wrap items-baseline gap-x-2">
            <b className="whitespace-nowrap text-base font-extrabold tabular-nums">{money(product.promotionalPrice ?? product.price)}</b>
            {hasPromotion && <del className="whitespace-nowrap text-xs text-text-secondary">{money(product.price)}</del>}
          </span>
          <button type="button" disabled={!open} onClick={add} aria-label={`Adicionar ${product.name}`} className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-lime px-2.5 text-xs font-extrabold text-[#0F141A] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-45">
            <Plus aria-hidden="true" className="h-4 w-4" />Adicionar
          </button>
        </div>
      </div>
      <div className="relative min-h-24 self-stretch overflow-hidden rounded-xl bg-background">
        {product.imageUrl ? <img src={product.imageUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" /> : <span className="absolute inset-0 grid place-items-center text-text-secondary"><ImageIcon aria-hidden="true" className="h-5 w-5" /></span>}
        {!open && <span className="absolute inset-0 grid place-items-center bg-sidebar/70 px-1 text-center text-[10px] font-semibold text-white">Pedidos fechados</span>}
      </div>
    </article>
  );
}

type CartRowsProps = {
  addonPrice: (product: Product, addons: MenuAddonSelection[]) => number;
  setQuantity: (item: CartItem, quantity: number) => void;
};

function CartPanel({ cart, subtotal, developmentFeeCents, addonPrice, setQuantity, checkout }: CartRowsProps & { cart: CartItem[]; subtotal: number; developmentFeeCents: number; checkout: () => void }) {
  const count = cart.reduce((total, item) => total + item.quantity, 0);
  return (
    <section className="mf-card overflow-hidden">
      <header className="flex items-center gap-3 border-b border-border p-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-success/10 text-success"><ShoppingBag aria-hidden="true" className="h-5 w-5" /></span>
        <h2 className="min-w-0 flex-1 text-lg font-extrabold">Sua sacola</h2>
        {count > 0 && <span className="rounded-full bg-background px-2.5 py-1 text-xs font-bold tabular-nums text-text-secondary">{count} {count === 1 ? 'item' : 'itens'}</span>}
      </header>
      {cart.length === 0 ? (
        <div className="px-5 py-9 text-center">
          <p className="font-bold">Sua sacola está vazia</p>
          <p className="mt-2 text-sm leading-5 text-text-secondary">Adicione produtos do cardápio para começar.</p>
        </div>
      ) : (
        <div className="p-4">
          <div className="divide-y divide-border">
            {cart.map((item) => <CartRow key={`${item._id}-${menuAddonKey(item.addons)}-${item.observation}`} item={item} addonPrice={addonPrice} setQuantity={setQuantity} />)}
          </div>
          <div className="mt-4 space-y-2 rounded-xl border border-border bg-background p-3 text-sm">
            <p className="flex justify-between gap-2"><span className="text-text-secondary">Subtotal dos produtos</span><b className="whitespace-nowrap tabular-nums">{money(subtotal)}</b></p>
            <DevelopmentFeeRow amountCents={developmentFeeCents} />
          </div>
          <button type="button" onClick={checkout} className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-lime px-3 text-sm font-extrabold text-[#0F141A] hover:brightness-95">Finalizar pedido <ArrowRight aria-hidden="true" className="h-4 w-4" /></button>
          <p className="mt-3 text-xs leading-5 text-text-secondary">Entre ou crie sua conta para finalizar o pedido.</p>
        </div>
      )}
    </section>
  );
}

function CartRow({ item, addonPrice, setQuantity }: CartRowsProps & { item: CartItem }) {
  const unitPrice = (item.promotionalPrice ?? item.price) + addonPrice(item, item.addons);
  return (
    <div className="flex min-w-0 gap-3 py-3 first:pt-0 last:pb-0">
      {item.imageUrl ? <img src={item.imageUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" /> : <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-background text-text-secondary"><ImageIcon aria-hidden="true" className="h-4 w-4" /></span>}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap justify-between gap-x-2 gap-y-1 text-sm">
          <b className="break-words">{item.name}</b>
          <b className="whitespace-nowrap tabular-nums">{money(unitPrice * item.quantity)}</b>
        </div>
        {item.addons.length > 0 && <p className="mt-0.5 break-words text-xs leading-5 text-text-secondary">{menuAddonLabels(item.addonGroups ?? [], item.addons).join(', ')}</p>}
        {item.observation && <p className="mt-1 break-words text-xs leading-5 text-text-secondary">Obs.: {item.observation}</p>}
        <div className="mt-2 inline-flex items-center overflow-hidden rounded-lg border border-border bg-surface">
          <button type="button" aria-label={`Diminuir ${item.name}`} className="grid h-9 w-9 place-items-center hover:bg-background" onClick={() => setQuantity(item, item.quantity - 1)}><Minus aria-hidden="true" className="h-4 w-4" /></button>
          <b className="min-w-6 text-center text-xs tabular-nums">{item.quantity}</b>
          <button type="button" aria-label={`Aumentar ${item.name}`} className="grid h-9 w-9 place-items-center hover:bg-background" onClick={() => setQuantity(item, item.quantity + 1)}><Plus aria-hidden="true" className="h-4 w-4" /></button>
        </div>
      </div>
    </div>
  );
}

function MobileCartBar({ count, subtotal, developmentFeeCents, open }: { count: number; subtotal: number; developmentFeeCents: number; open: () => void }) {
  return (
    <aside className="mf-mobile-cart sticky inset-x-0 bottom-0 z-40 border-t border-border bg-surface px-3 pt-2 lg:hidden" style={{ paddingBottom: 'max(.65rem, env(safe-area-inset-bottom))' }}>
      <button type="button" onClick={open} className="mx-auto flex min-h-14 w-full max-w-2xl items-center justify-between gap-2 rounded-xl bg-sidebar px-3 py-2 text-white shadow-soft sm:gap-4 sm:px-4">
        <span className="flex min-w-0 items-center gap-2 sm:gap-3">
          <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-lime text-[#0F141A]">
            <ShoppingBag aria-hidden="true" className="h-4 w-4" />
            <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-white px-0.5 text-[9px] font-extrabold">{count}</span>
          </span>
          <span className="min-w-0 text-left">
            <b className="block text-sm">Finalizar pedido</b>
            {developmentFeeCents > 0 && <span className="block text-xs text-slate-300">Taxa de desenvolvimento {moneyCents(developmentFeeCents)}</span>}
          </span>
        </span>
        <span className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 text-right">
            {developmentFeeCents > 0 && <span className="block text-xs text-slate-300">Subtotal</span>}
            <b className="break-words text-sm tabular-nums">{money(subtotal)}</b>
          </span>
          <ArrowRight aria-hidden="true" className="h-4 w-4 text-lime" />
        </span>
      </button>
    </aside>
  );
}

function ModalFrame({ label, close, children, wide = false }: { label: string; close: () => void; children: React.ReactNode; wide?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeCurrent = useRef(close);
  closeCurrent.current = close;
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    const current = dialog.current;
    if (!current) return;
    return openModal(current, () => closeCurrent.current());
  }, []);

  return (
    <dialog
      ref={dialog}
      role="dialog"
      aria-label={label}
      onCancel={(event) => { event.preventDefault(); close(); }}
      onPointerDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget && isOutsideDialog(event.currentTarget.getBoundingClientRect(), event.clientX, event.clientY);
      }}
      onPointerCancel={() => { pressedBackdrop.current = false; }}
      onClick={(event) => {
        const outside = pressedBackdrop.current && event.target === event.currentTarget && isOutsideDialog(event.currentTarget.getBoundingClientRect(), event.clientX, event.clientY);
        pressedBackdrop.current = false;
        if (outside) close();
      }}
      className={`mf-menu-dialog fixed inset-x-0 bottom-0 top-auto m-0 min-w-0 max-h-[94dvh] w-full overflow-x-hidden overflow-y-auto overscroll-contain rounded-t-2xl border border-border bg-surface p-0 text-text-primary shadow-soft backdrop:bg-black/55 sm:inset-0 sm:m-auto sm:rounded-2xl ${wide ? 'sm:w-[calc(100%-2rem)] sm:max-w-4xl' : 'sm:w-[calc(100%-2rem)] sm:max-w-xl'}`}
    >
      <div>{children}</div>
    </dialog>
  );
}

function ProductModal({ product, selected, observation, setObservation, toggle, close, canAdd, total, confirm }: { product: Product; selected: MenuAddonSelection[]; observation: string; setObservation: (value: string) => void; toggle: (group: AddonGroup, addonId: string) => void; close: () => void; canAdd: boolean; total: number; confirm: () => void }) {
  return (
    <ModalFrame label={`Personalizar ${product.name}`} close={close}>
      <div className="flex min-w-0 items-start justify-between gap-3 border-b border-border p-4 sm:p-5">
        <div className="min-w-0">
          <h2 className="break-words text-xl font-extrabold tracking-tight sm:text-2xl">{product.name}</h2>
          {product.description && <p className="mt-1 text-sm leading-5 text-text-secondary">{product.description}</p>}
        </div>
        <button type="button" onClick={close} aria-label="Fechar produto" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border hover:bg-background"><X aria-hidden="true" className="h-4 w-4" /></button>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {product.imageUrl && <img src={product.imageUrl} alt="" className="h-36 w-full rounded-xl object-cover sm:h-48" />}

        {(product.addonGroups ?? []).map((group) => (
          <fieldset key={group._id} className="rounded-xl border border-border p-3 sm:p-4">
            <legend className="px-1 text-sm font-bold">
              {group.name}{group.required && <span className="ml-2 text-xs text-danger">Obrigatório</span>}
            </legend>
            <p className="mb-2 text-xs leading-5 text-text-secondary">
              Escolha de {group.min ?? (group.required ? 1 : 0)} a {group.max} opções.
              {group.pricingMode === 'MAX' && ' Se escolher mais de uma, será cobrada somente a mais cara.'}
            </p>
            <div className="space-y-2">
              {group.addons.map((addon) => {
                const active = selected.some(selection => selection.groupId === group._id && selection.addonId === addon._id);
                return (
                  <label key={addon._id} className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm ${active ? 'border-success/40 bg-success/10' : 'border-border bg-surface'}`}>
                    <span className="flex min-w-0 items-center gap-2"><input type="checkbox" checked={active} onChange={() => toggle(group, addon._id)} className="h-4 w-4 shrink-0" /><span className="break-words font-semibold">{addon.name}</span></span>
                    <b className="shrink-0 whitespace-nowrap tabular-nums">{addonAmount(addon) > 0 ? `+ ${money(addonAmount(addon))}` : 'Grátis'}</b>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ))}

        <label className="block text-sm font-semibold" htmlFor={`observation-${product._id}`}>
          Observação para este item <span className="font-normal text-text-secondary">(opcional)</span>
          <textarea id={`observation-${product._id}`} maxLength={500} rows={3} value={observation} onChange={(event) => setObservation(event.target.value)} placeholder="Ex.: sem cebola, molho separado" className="field" />
          <span className="mt-1 block text-right text-xs tabular-nums text-text-secondary">{observation.length}/500</span>
        </label>
      </div>

      <footer className="mf-dialog-footer sticky bottom-0 border-t border-border bg-surface p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button type="button" disabled={!canAdd} onClick={confirm} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-lime px-4 text-sm font-extrabold uppercase text-[#0F141A] disabled:opacity-45">
          <Plus aria-hidden="true" className="h-4 w-4" /> Adicionar · {money(total)}
        </button>
      </footer>
    </ModalFrame>
  );
}

function CheckoutModal({ restaurant, cart, checkoutItems, subtotal, addonPrice, setQuantity, close, submit, fulfillment, setFulfillment, customer, submitting, accountStep, accountBlocked, pricingRevision }: { restaurant: Restaurant; cart: CartItem[]; checkoutItems: CheckoutItem[] | null; subtotal: number; addonPrice: (product: Product, addons: MenuAddonSelection[]) => number; setQuantity: (item: CartItem, quantity: number) => void; close: () => void; submit: (event: FormEvent<HTMLFormElement>, quote: CheckoutQuote) => Promise<CheckoutQuote | undefined>; fulfillment: 'PICKUP' | 'DELIVERY'; setFulfillment: (value: 'PICKUP' | 'DELIVERY') => void; customer?: { id: string; name: string; phone?: string }; submitting: boolean; accountStep: ReactNode; accountBlocked: boolean; pricingRevision: number }) {
  const methods = useMemo(() => restaurant.paymentMethods.filter(method => method.active !== false), [restaurant.paymentMethods]);
  const zones = useMemo(() => restaurant.deliveryZones.filter(zone => zone.active !== false), [restaurant.deliveryZones]);
  const deliveryOffered = canOfferDelivery(restaurant);
  const [payment, setPayment] = useState(methods[0]?.method ?? '');
  const [zoneId, setZoneId] = useState(zones.find(item=>item.coverageType==='ALL')?._id ?? '');
  const [name, setName] = useState(customer?.name ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [addressComplete, setAddressComplete] = useState(false);
  const [address, setAddress] = useState<CheckoutAddressDraft>({ zipCode:'', street:'', number:'', neighborhood:'', complement:'', reference:'' });
  const [postalError, setPostalError] = useState('');
  const [lookingUpPostalCode, setLookingUpPostalCode] = useState(false);
  const postalLookup = useRef<AbortController | null>(null);
  const [savedAddresses, setSavedAddresses] = useState<SavedDeliveryAddress[]>([]);
  const [selectedSavedAddressId, setSelectedSavedAddressId] = useState('');
  const [savedAddressNotice, setSavedAddressNotice] = useState('');
  const addressDefaults = useRef(new CheckoutAddressDefaults(customer?.id)).current;
  const currentDeliveryArea = useRef(restaurant);
  currentDeliveryArea.current = restaurant;
  const customerSession = customer ? getCustomerSession() : null;
  const customerSessionToken = customerSession?.user.id === customer?.id ? customerSession?.accessToken : undefined;
  const [cashChange, setCashChange] = useState(noCashChange);
  const quoteRequests = useRef(new RequestSequencer()).current;
  const [quoteState, setQuoteState] = useState<QuoteState>();
  const [quoteRetry, setQuoteRetry] = useState(0);
  const [couponDraft, setCouponDraft] = useState('');
  const [couponCode, setCouponCode] = useState('');
  useEffect(() => {
    if (!customer) return;
    const changedAccount = addressDefaults.useCustomer(customer.id);
    setName(current => changedAccount ? customer.name : current || customer.name);
    setPhone(current => changedAccount ? customer.phone ?? '' : current || customer.phone || '');
    if (changedAccount) {
      cancelPostalLookup();
      setAddress({ zipCode: '', street: '', number: '', neighborhood: '', complement: '', reference: '' });
      setSelectedSavedAddressId('');
      setSavedAddressNotice('');
      setZoneId(zones.find(zone => zone.coverageType === 'ALL')?._id ?? '');
      setPostalError('');
    }
  }, [customer, addressDefaults]);
  useEffect(() => {
    if (!methods.some((item) => item.method === payment)) {
      setPayment(methods[0]?.method ?? '');
      setCashChange(noCashChange);
    }
  }, [methods, payment]);
  useEffect(() => { if (!zones.some(item => item._id === zoneId)) setZoneId(zones.find(item=>item.coverageType==='ALL')?._id ?? ''); }, [zones, zoneId]);
  useEffect(() => {
    if (fulfillment === 'PICKUP' && !restaurant.pickupEnabled && deliveryOffered) setFulfillment('DELIVERY');
    if (fulfillment === 'DELIVERY' && !deliveryOffered && restaurant.pickupEnabled) setFulfillment('PICKUP');
  }, [deliveryOffered, fulfillment, restaurant.pickupEnabled, setFulfillment]);
  useEffect(() => {
    setSavedAddresses([]);
    const session = getCustomerSession();
    if (!customer?.id || session?.user.id !== customer.id) return;
    const controller = new AbortController();
    void fetch(apiUrl('/customer/me'), { headers: { Authorization: `Bearer ${session.accessToken}` }, cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) return;
        const profile = await response.json() as { addresses?: typeof savedAddresses };
        if (controller.signal.aborted || getCustomerSession()?.accessToken !== session.accessToken) return;
        const addresses = Array.isArray(profile.addresses) ? profile.addresses : [];
        setSavedAddresses(addresses);
        const selection = addressDefaults.resolve(customer.id, addresses, currentDeliveryArea.current);
        if (selection.kind === 'selected') {
          cancelPostalLookup();
          setSelectedSavedAddressId(selection.id);
          setAddress(selection.address);
          setZoneId(selection.zoneId);
          setPostalError('');
          setSavedAddressNotice(selection.primary ? 'Seu endereço principal já está preenchido.' : 'Seu endereço salvo já está preenchido.');
        } else if (selection.kind === 'unavailable') {
          setSavedAddressNotice(`${selection.primary ? 'Seu endereço principal' : 'Seu endereço salvo'} não é atendido por esta loja. Escolha outro endereço salvo ou informe um endereço na área de entrega.`);
        }
      }).catch(() => undefined);
    return () => controller.abort();
  }, [customer?.id, customerSessionToken, addressDefaults]);
  useEffect(() => () => postalLookup.current?.abort(), []);
  const universalZone = zones.find(zone => zone.coverageType === 'ALL');
  const selectedZone = universalZone ?? zones.find(zone => zone._id === zoneId);
  const deliveryZoneId = fulfillment === 'DELIVERY' ? selectedZone?._id : undefined;
  const quoteInput = useMemo<QuoteInput | undefined>(() => {
    if (!checkoutItems?.length || !restaurant.canAcceptOrdersNow || (fulfillment === 'DELIVERY' && !deliveryZoneId)) return;
    return { fulfillment, items: checkoutItems, deliveryZoneId, couponCode: couponCode || undefined };
  }, [checkoutItems, deliveryZoneId, fulfillment, restaurant.canAcceptOrdersNow, couponCode, pricingRevision]);
  const currentQuoteState = quoteState?.input === quoteInput ? quoteState : undefined;
  const quote = currentQuoteState && 'quote' in currentQuoteState ? currentQuoteState.quote : undefined;
  const quoteError = currentQuoteState && 'error' in currentQuoteState ? currentQuoteState.error : undefined;
  const quoteChanged = currentQuoteState && 'changed' in currentQuoteState && currentQuoteState.changed;

  useEffect(() => {
    if (!quoteInput) return;
    const sequence = quoteRequests.begin();
    const controller = new AbortController();
    async function loadQuote(input: QuoteInput) {
      try {
        const response = await fetch(apiUrl(`/restaurants/${restaurant._id}/orders/quote`), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(input),
          cache: 'no-store',
          signal: controller.signal,
        });
        const result: unknown = await response.json().catch(() => null);
        if (!quoteRequests.isCurrent(sequence)) return;
        if (!response.ok || !isCheckoutQuote(result)) {
          const { message } = (result ?? {}) as { message?: string | string[] };
          const detail = response.status === 400 ? (Array.isArray(message) ? message[0] : message) : '';
          setQuoteState({ input, error: detail || 'Não foi possível conferir o total do pedido.' });
          return;
        }
        setQuoteState({ input, quote: result, changed: pricingRevision > 0 });
      } catch {
        if (quoteRequests.isCurrent(sequence)) {
          setQuoteState({ input, error: 'Não foi possível conectar para conferir o total do pedido.' });
        }
      }
    }
    void loadQuote(quoteInput);
    return () => {
      quoteRequests.invalidate();
      controller.abort();
    };
  }, [quoteInput, quoteRequests, quoteRetry, restaurant._id, pricingRevision]);
  useEffect(()=>setAddressComplete(['zipCode','street','number','neighborhood'].every(field=>address[field as keyof typeof address].trim().length>0)),[address]);
  function cancelPostalLookup() {
    postalLookup.current?.abort();
    postalLookup.current = null;
    setLookingUpPostalCode(false);
  }
  function editAddress(field: keyof CheckoutAddressDraft, value: string) {
    addressDefaults.keepChoice();
    cancelPostalLookup();
    setSelectedSavedAddressId('');
    setSavedAddressNotice('');
    setAddress(current => ({ ...current, [field]: value }));
    if (field === 'zipCode') setPostalError('');
  }
  function chooseSavedAddress(id: string) {
    addressDefaults.keepChoice();
    cancelPostalLookup();
    const saved = id ? savedAddresses.find(item => item._id === id) : undefined;
    if (id && !saved) return;
    const selection = selectDeliveryAddress(saved, restaurant);
    if (selection.ok === false) { setPostalError(selection.error); return; }
    setSelectedSavedAddressId(id);
    setAddress(selection.address);
    setZoneId(selection.zoneId);
    setPostalError('');
    setSavedAddressNotice('');
  }
  async function lookupPostalCode() {
    const digits = address.zipCode.replace(/\D/g, '');
    cancelPostalLookup();
    if (digits.length !== 8) return;
    const controller = new AbortController();
    postalLookup.current = controller;
    setLookingUpPostalCode(true);
    setPostalError('');
    try {
      const response = await fetch(`https://viacep.com.br/ws/${digits}/json/`, { signal: controller.signal });
      const data = await response.json() as { erro?: boolean; logradouro?: string; bairro?: string; localidade?: string; uf?: string };
      if (controller.signal.aborted || postalLookup.current !== controller) return;
      if (!response.ok || data.erro) throw new Error('CEP não encontrado.');
      if (data.localidade?.localeCompare(restaurant.city ?? '', 'pt-BR', { sensitivity: 'base' }) !== 0 || data.uf?.toUpperCase() !== restaurant.state?.toUpperCase()) {
        setPostalError(`Este estabelecimento realiza entregas somente em ${restaurant.city} - ${restaurant.state}.`);
        return;
      }
      const matching = zones.find(zone => zone.coverageType !== 'ALL' && zone.name.localeCompare(data.bairro ?? '', 'pt-BR', { sensitivity: 'base' }) === 0);
      if (!universalZone && data.bairro) setZoneId(matching?._id ?? '');
      setAddress(current => ({ ...current, street: data.logradouro || current.street, neighborhood: (!universalZone ? matching?.name : undefined) || data.bairro || current.neighborhood }));
    } catch (error) {
      if (!controller.signal.aborted && postalLookup.current === controller) setPostalError(error instanceof Error ? error.message : 'Não foi possível consultar o CEP.');
    } finally {
      if (postalLookup.current === controller) { postalLookup.current = null; setLookingUpPostalCode(false); }
    }
  }
  const subtotalCents = quote?.subtotalCents ?? Math.round(subtotal * 100);
  const deliveryFeeCents = quote?.deliveryFeeCents ?? (fulfillment === 'DELIVERY' ? selectedZone?.feeCents ?? Math.round((selectedZone?.fee ?? 0) * 100) : 0);
  const customerServiceFeeCents = quote?.customerServiceFeeCents ?? restaurant.customerServiceFeeCents ?? 0;
  const developmentFeeCents = quote?.developmentFeeCents ?? restaurant.developmentFeeCents ?? 0;
  const discountCents = quote?.discountCents ?? 0;
  const changeForCents = parseCashTenderedCents(cashChange.tendered);
  const cashValid = !cashChange.needsChange || !quote || (changeForCents !== undefined && changeForCents >= quote.totalCents);
  const invalidReason = !restaurant.canAcceptOrdersNow ? 'Este estabelecimento não está recebendo pedidos agora.'
    : cart.length === 0 ? 'Sua sacola está vazia.'
    : !checkoutItems ? 'Um adicional mudou no cardápio. Remova o item afetado e adicione-o novamente.'
    : subtotalCents < restaurant.minimumOrderCents ? `O pedido mínimo é ${moneyCents(restaurant.minimumOrderCents)}.`
    : couponDraft.trim() !== couponCode ? 'Aplique ou remova o cupom antes de confirmar.'
    : !name.trim() ? 'Informe seu nome.'
    : !phone.trim() ? 'Informe seu telefone.'
    : fulfillment === 'DELIVERY' && !selectedZone ? 'Entrega não disponível para esta região.'
    : fulfillment === 'DELIVERY' && lookingUpPostalCode ? 'Aguarde a consulta do CEP.'
    : fulfillment === 'DELIVERY' && Boolean(postalError) ? postalError
    : fulfillment === 'DELIVERY' && !addressComplete ? 'Preencha o endereço completo para entrega.'
    : methods.length === 0 ? 'Este estabelecimento ainda não configurou formas de pagamento.'
    : !payment ? 'Selecione uma forma de pagamento.'
    : payment === 'CASH' && !cashValid ? 'Configure um valor de troco válido.' : '';
  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quote || !quoteInput || invalidReason || submitting || accountBlocked) return;
    const updated = await submit(event, quote);
    if (updated) {
      quoteRequests.invalidate();
      setQuoteState({ input: quoteInput, quote: updated, changed: true });
    }
  }

  return (
    <ModalFrame label="Finalizar pedido" close={close} wide>
        <header className="flex items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-6">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">Finalizar pedido</h2>
            <p className="mt-1 text-sm text-text-secondary">{restaurant.tradeName || restaurant.name}</p>
          </div>
          <button type="button" disabled={submitting} onClick={close} aria-label="Fechar checkout" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-border disabled:opacity-50"><X aria-hidden="true" className="h-4 w-4" /></button>
        </header>
        {accountStep}
        <div hidden={accountBlocked}>
      <form onSubmit={(event) => void confirm(event)}>
        <fieldset disabled={submitting || accountBlocked} className="grid min-w-0 gap-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
          <div className="min-w-0 space-y-4">
            <CheckoutSection title="Seus dados">
              {customer && <p className="mb-3 text-sm text-text-secondary">Pedido vinculado à conta de <b className="text-text-primary">{customer.name}</b>.</p>}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-semibold">Nome<input required name="name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className="field" /></label>
                <label className="text-sm font-semibold">Telefone<input required name="phone" type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} className="field" /></label>
              </div>
            </CheckoutSection>

            <CheckoutSection title="Como receber">
              <div className="grid gap-2 sm:grid-cols-2">
                {restaurant.pickupEnabled && <label className={`flex min-h-11 items-center gap-2 rounded-lg border p-3 text-sm font-semibold ${fulfillment === 'PICKUP' ? 'border-success/40 bg-success/10' : 'border-border'}`}><input type="radio" name="fulfillmentChoice" checked={fulfillment === 'PICKUP'} onChange={() => setFulfillment('PICKUP')} />Retirar no estabelecimento</label>}
                {deliveryOffered && <label className={`flex min-h-11 items-center gap-2 rounded-lg border p-3 text-sm font-semibold ${fulfillment === 'DELIVERY' ? 'border-success/40 bg-success/10' : 'border-border'}`}><input type="radio" name="fulfillmentChoice" checked={fulfillment === 'DELIVERY'} onChange={() => setFulfillment('DELIVERY')} />Entrega</label>}
              </div>
              {restaurant.deliveryEnabled && !deliveryOffered && <p className="mt-2 text-sm text-text-secondary">{restaurant.deliveryUnavailableReason || 'Entrega temporariamente indisponível.'}</p>}
            </CheckoutSection>

            {(fulfillment === 'DELIVERY' || restaurant.address || restaurant.city || restaurant.state || restaurant.pickupInstructions || restaurant.mapUrl) && <CheckoutSection title={fulfillment === 'DELIVERY' ? 'Endereço de entrega' : 'Retirada'}>
              {fulfillment === 'DELIVERY' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <p className="text-sm text-text-secondary sm:col-span-2">O endereço de entrega será salvo na sua conta para os próximos pedidos.</p>
                  {savedAddresses.length > 0 && (
                    <label className="text-sm font-semibold sm:col-span-2">
                      Usar endereço salvo
                      <select className="field" value={selectedSavedAddressId} onChange={(event) => chooseSavedAddress(event.target.value)}>
                        <option value="">Usar outro endereço</option>
                        {savedAddresses.map(item => {
                          const eligible = selectDeliveryAddress(item, restaurant).ok;
                          return <option key={item._id} value={item._id} disabled={!eligible}>{item.label}{item.primary ? ' · Principal' : ''} · {item.street}, {item.number}{item.complement ? ` · ${item.complement}` : ''} · {item.neighborhood}, {item.city}/{item.state}{eligible ? '' : ' — Fora da área de entrega'}</option>;
                        })}
                      </select>
                    </label>
                  )}
                  {savedAddressNotice && <p role="status" className="text-sm text-text-secondary sm:col-span-2">{savedAddressNotice}</p>}

                  <label className="text-sm font-semibold">
                    CEP
                    <input required name="zipCode" inputMode="numeric" autoComplete="postal-code" value={address.zipCode} onChange={(event) => editAddress('zipCode', event.target.value)} onBlur={() => void lookupPostalCode()} className="field" />
                    {lookingUpPostalCode && <small className="mt-1 block text-text-secondary">Consultando CEP…</small>}
                  </label>

                  <label className="text-sm font-semibold">
                    Bairro
                    {universalZone ? (
                      <input required maxLength={100} name="neighborhood" value={address.neighborhood} onChange={(event) => editAddress('neighborhood', event.target.value)} className="field" placeholder="Informe seu bairro" />
                    ) : (
                      <select required name="deliveryZoneId" className="field" value={zoneId} onChange={(event) => {
                        setZoneId(event.target.value);
                        const chosen = zones.find((zone) => zone._id === event.target.value);
                        editAddress('neighborhood', chosen?.name ?? '');
                      }}>
                        <option value="">Selecione o bairro</option>
                        {zones.filter((zone) => zone.coverageType !== 'ALL').map((zone) => <option key={zone._id} value={zone._id}>{zone.name}</option>)}
                      </select>
                    )}
                    {universalZone && <input type="hidden" name="deliveryZoneId" value={universalZone._id} />}
                    {!universalZone && <input type="hidden" name="neighborhood" value={address.neighborhood} />}
                  </label>

                  {([['street', 'Rua', true], ['number', 'Número', true], ['complement', 'Complemento', false], ['reference', 'Referência', false]] as const).map(([key, label, required]) => (
                    <label key={key} className="text-sm font-semibold">{label}<input required={required} name={key} value={address[key]} onChange={(event) => editAddress(key, event.target.value)} className="field" /></label>
                  ))}
                  <label className="text-sm font-semibold">Cidade<input required readOnly name="city" value={restaurant.city ?? ''} className="field" /></label>
                  <label className="text-sm font-semibold">UF<input required readOnly name="state" value={restaurant.state ?? ''} className="field" /></label>
                  {postalError && <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm font-semibold text-danger sm:col-span-2">{postalError}</p>}
                </div>
              ) : (
                <div className="space-y-2 text-sm text-text-secondary">
                  <p>{restaurant.address || [restaurant.city, restaurant.state].filter(Boolean).join(' - ')}</p>
                  {restaurant.pickupInstructions && <p>{restaurant.pickupInstructions}</p>}
                  {restaurant.mapUrl && <a href={restaurant.mapUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 font-bold text-success hover:underline"><MapPin aria-hidden="true" className="h-4 w-4" />Como chegar</a>}
                </div>
              )}
            </CheckoutSection>}

            <CheckoutSection title="Pagamento">
              {methods.length ? (
                <label className="block text-sm font-semibold">
                  Forma de pagamento
                  <select required name="paymentMethod" className="field" value={payment} onChange={(event) => { setPayment(event.target.value); setCashChange(noCashChange); }}>
                    {methods.map((item) => <option key={item._id} value={item.method}>{paymentMethodLabel(item.method, item.name)}</option>)}
                  </select>
                </label>
              ) : (
                <p role="alert" className="rounded-lg border border-warning/40 bg-background p-3 text-sm">Este estabelecimento ainda não configurou formas de pagamento.</p>
              )}
              {payment === 'CASH' && <CashChange draft={cashChange} setDraft={setCashChange} totalCents={quote?.totalCents} changeForCents={changeForCents} valid={cashValid} />}
            </CheckoutSection>
          </div>

          <div className="min-w-0 space-y-4 lg:sticky lg:top-3">
            <CheckoutSection title="Seu pedido">
              <div className="divide-y divide-border">
                {cart.map((item) => <CartRow key={`${item._id}-${menuAddonKey(item.addons)}-${item.observation}`} item={item} addonPrice={addonPrice} setQuantity={setQuantity} />)}
              </div>
            </CheckoutSection>

            <CheckoutSection title="Cupom de desconto">
              <input type="hidden" name="couponCode" value={couponCode}/>
              <label className="text-sm font-semibold">Código do cupom<input className="field" maxLength={32} value={couponDraft} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault();}} onChange={e=>setCouponDraft(e.target.value.toUpperCase())}/></label>
              <div className="mt-2 flex flex-wrap gap-2"><button type="button" className="mf-button" disabled={!/^[A-Z0-9_-]{3,32}$/.test(couponDraft.trim())} onClick={()=>setCouponCode(couponDraft.trim())}>Aplicar</button>{(couponCode||couponDraft)&&<button type="button" className="mf-button" onClick={()=>{setCouponDraft('');setCouponCode('');}}>Remover</button>}</div>
              {couponCode&&<p className="mt-2 text-xs text-text-secondary">Cupom selecionado: {couponCode}</p>}
            </CheckoutSection>
            <CheckoutSection title="Resumo">
              <div className="space-y-2 text-sm">
                <p className="flex justify-between gap-3"><span className="text-text-secondary">Subtotal dos produtos</span><b className="tabular-nums">{moneyCents(subtotalCents)}</b></p>
                <p className="flex justify-between gap-3"><span className="text-text-secondary">Taxa de entrega</span><b className="tabular-nums">{fulfillment === 'DELIVERY' && !deliveryZoneId ? 'Selecione o bairro' : moneyCents(deliveryFeeCents)}</b></p>
                {discountCents > 0 && <p className="flex justify-between gap-3"><span className="text-text-secondary">Desconto</span><b>−{moneyCents(discountCents)}</b></p>}
                {customerServiceFeeCents > 0 && <p className="flex justify-between gap-3"><span className="text-text-secondary">Taxa de serviço Menu Flow</span><b>{moneyCents(customerServiceFeeCents)}</b></p>}
                <DevelopmentFeeRow amountCents={developmentFeeCents} />
                {quote && <p className="flex justify-between gap-3 border-t border-border pt-3 text-base font-extrabold tabular-nums"><span>Total</span><span>{moneyCents(quote.totalCents)}</span></p>}
              </div>

              {quoteInput && !currentQuoteState && <p role="status" className="mt-3 text-sm text-text-secondary">Conferindo o total do pedido…</p>}
              {quoteError && (
                <div className="mt-3 rounded-lg border border-danger/25 bg-danger/10 p-3 text-sm">
                  <p role="alert" className="font-semibold text-danger">{quoteError}</p>
                  <button type="button" className="mt-1 min-h-10 font-semibold underline" onClick={() => { setQuoteState(undefined); setQuoteRetry((attempt) => attempt + 1); }}>Conferir total novamente</button>
                </div>
              )}
              {quoteChanged && <p role="alert" className="mt-3 rounded-lg border border-warning/50 bg-background p-3 text-sm font-semibold">O valor do pedido mudou. Confira o novo resumo e confirme novamente.</p>}
            </CheckoutSection>
          </div>
        </fieldset>

        <footer className="mf-dialog-footer sticky bottom-0 z-10 flex flex-col gap-2 border-t border-border bg-surface px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))] sm:px-6 md:flex-row md:items-center md:justify-end md:gap-4">
          {invalidReason && <p role="alert" className="text-xs font-semibold text-danger sm:text-sm">{invalidReason}</p>}
          <button type="submit" disabled={submitting || accountBlocked || Boolean(invalidReason) || !quote} className="min-h-12 shrink-0 rounded-xl bg-lime px-4 text-sm font-extrabold uppercase text-[#0F141A] disabled:opacity-45">
            {submitting ? 'Enviando…' : quote ? `Confirmar pedido · ${moneyCents(quote.totalCents)}` : 'Confirmar pedido'}
          </button>
        </footer>
      </form>
        </div>
    </ModalFrame>
  );
}

function CheckoutSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="rounded-xl border border-border bg-surface p-3 sm:p-4"><h3 className="mb-3 text-base font-extrabold">{title}</h3>{children}</section>;
}

function StatePage({ message, error = false }: { message: string; error?: boolean }) {
  return (
    <main className="mx-auto flex min-h-80 max-w-xl items-center justify-center px-4 py-10">
      <div className="mf-card w-full px-5 py-8 text-center">
        <BrandLogo variant="wordmark" className="mb-5 h-9 w-auto [&_img]:h-full [&_img]:w-auto" />
        <p role={error ? 'alert' : 'status'} className={`text-sm font-semibold ${error ? 'text-danger' : 'text-text-secondary'}`}>{message}</p>
        {error && <Link href="/#explorar" className="mt-4 inline-flex min-h-10 items-center justify-center rounded-lg border border-border px-3 text-sm font-semibold">Explorar estabelecimentos</Link>}
      </div>
    </main>
  );
}

function CashChange({ draft, setDraft, totalCents, changeForCents, valid }: { draft: CashChangeDraft; setDraft: (draft: CashChangeDraft) => void; totalCents?: number; changeForCents?: number; valid: boolean }) {
  return (
    <fieldset className="mt-4 rounded-xl border border-border bg-background p-3">
      <legend className="px-1 text-sm font-semibold">Precisa de troco?</legend>
      <div className="flex min-h-10 flex-wrap items-center gap-x-5 gap-y-2">
        <label className="flex items-center gap-2 text-sm font-semibold"><input required type="radio" name="needsChange" value="no" checked={!draft.needsChange} onChange={() => setDraft(noCashChange)} />Não</label>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="radio" name="needsChange" value="yes" checked={draft.needsChange} onChange={() => setDraft({ ...draft, needsChange: true })} />Sim</label>
      </div>
      {draft.needsChange && (
        <>
          <label className="mt-2 block text-sm font-semibold">
            Troco para quanto?
            <input required name="changeFor" inputMode="decimal" placeholder="R$ 50,00" value={draft.tendered} onChange={(event) => setDraft({ ...draft, tendered: event.target.value })} className="field" />
          </label>
          {changeForCents !== undefined && totalCents !== undefined && (
            <p className={`mt-2 text-sm font-semibold ${valid ? 'text-success' : 'text-danger'}`}>{valid ? `Troco estimado: ${moneyCents(changeForCents - totalCents)}` : 'O valor para troco não pode ser menor que o total do pedido.'}</p>
          )}
        </>
      )}
    </fieldset>
  );
}
