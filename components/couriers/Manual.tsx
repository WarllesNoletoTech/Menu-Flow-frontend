import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../AuthProvider';
import { useDashboard } from '../dashboard/DashboardContext';
import { Dialog } from '../ui/dashboard';
import { errorText } from './model';
type Product = { name: string; _id: string; active: boolean };
export function Manual() {
  const { request } = useDashboard(),
    { user } = useAuth();
  const [items, set] = useState<Product[]>(),
    [rows, count] = useState(1),
    [error, fail] = useState(''),
    [key, reset] = useState(''),
    [busy, wait] = useState(false),
    [saved, ok] = useState(''),
    [link, share] = useState('');
  async function open() {
    try {
      share('');
      reset(crypto.randomUUID());
      count(1);
      fail('');
      ok('');
      set((await request<Product[]>('/restaurants/me/catalog/products')).filter((p) => p.active !== false));
    } catch (e) {
      fail(errorText(e));
    }
  }
  async function save(form: HTMLFormElement) {
    const f = new FormData(form);
    const field = (k: string) => String(f.get(k) || '').trim();
    wait(true);
    fail('');
    try {
      const result = await request<{ orderNumber: string; publicToken?: string }>(
        '/restaurants/' + user?.restaurantId + '/orders/manual',
        {
          method: 'POST',
          headers: { 'Idempotency-Key': key },
          body: JSON.stringify({
            fulfillment: 'DELIVERY',
            customerName: field('name'),
            phone: field('phone'),
            paymentMethod: field('payment'),
            needsChange: !!field('change'),
            ...(field('change') && { changeForCents: Math.round(100 * Number(field('change'))) }),
            address: Object.fromEntries(
              ['zipCode', 'street', 'number', 'neighborhood', 'complement', 'reference'].map((k) => [k, field(k)]),
            ),
            items: Array.from({ length: rows }, (_, i) => ({
              productId: field('item' + i),
              quantity: Number(field('qty' + i)),
              observation: field('obs' + i),
            })),
          }),
        },
      );
      if (result.publicToken)
        share('/acompanhar/' + result.orderNumber + '?token=' + encodeURIComponent(result.publicToken));
      ok('Pedido #' + result.orderNumber + ' criado. Aceite e acompanhe em Pedidos.');
      set(undefined);
    } catch (e) {
      fail(errorText(e));
    } finally {
      wait(false);
    }
  }
  return (
    <div>
      <button className="mf-button mf-button--primary" onClick={() => void open()}>
        <Plus size={17} /> Pedido manual
      </button>
      {saved && <p role="status">{saved}</p>}
      {link && (
        <a href={link} target="_blank" rel="noreferrer" className="mf-button">
          Acompanhamento do cliente
        </a>
      )}
      {!items && error && <p role="alert">{error}</p>}
      {items && (
        <Dialog
          title="Pedido para entrega"
          description="O cardápio, as taxas da loja e as regras do checkout serão aplicados."
          onClose={() => !busy && set(undefined)}
          wide
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save(e.currentTarget);
            }}
            className="grid gap-3 text-sm sm:grid-cols-2"
          >
            {Object.entries({
              name: 'Cliente',
              phone: 'Telefone',
              zipCode: 'CEP',
              street: 'Rua',
              number: 'Número',
              neighborhood: 'Bairro',
              complement: 'Complemento',
              reference: 'Referência',
            }).map(([k, label]) => (
              <label key={k}>
                {label}
                <input className="field" name={k} required={!['complement', 'reference'].includes(k)} />
              </label>
            ))}
            <label>
              Pagamento
              <select className="field" name="payment">
                <option value="PIX">Pix</option>
                <option value="CASH">Dinheiro</option>
                <option value="CREDIT_CARD">Crédito</option>
                <option value="DEBIT_CARD">Débito</option>
              </select>
            </label>
            <label>
              Troco para (R$)
              <input className="field" name="change" type="number" step="0.01" min="0" />
            </label>
            {Array.from({ length: rows }, (_, i) => (
              <div key={i} className="grid gap-2 sm:col-span-2 sm:grid-cols-[2fr_1fr_2fr]">
                <label>
                  Produto
                  <select className="field" required name={'item' + i}>
                    {items.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Qtd.
                  <input className="field" name={'qty' + i} type="number" min={1} defaultValue="1" required />
                </label>
                <label>
                  Observação
                  <input className="field" name={'obs' + i} />
                </label>
              </div>
            ))}
            <button type="button" className="mf-button" onClick={() => count(rows + 1)}>
              Adicionar item
            </button>
            <button disabled={busy} className="mf-button mf-button--primary">
              Criar pedido
            </button>
            {error && (
              <p role="alert" className="text-danger sm:col-span-2">
                {error}
              </p>
            )}
          </form>
        </Dialog>
      )}
    </div>
  );
}
