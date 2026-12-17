'use client';
import { useState } from 'react';
const groups: Record<string, Record<string, string>> = {
  Pedidos: {
    STORE_PAUSE:'Pausar e reativar a loja no Menu Flow e no iFood',
    ORDERS_VIEW: 'Consultar pedidos',
    ORDERS_UPDATE: 'Aceitar e atualizar etapas',
    ORDERS_CANCEL: 'Cancelar ou recusar',
    ORDERS_PRICES: 'Ver total e pagamento',
  },
  Mesas: {
    TABLES_VIEW: 'Ver mesas e comandas',
    TABLES_OPEN: 'Abrir mesa',
    TABLES_ORDER: 'Lançar itens e pedidos',
    TABLES_DELIVER: 'Entregar na mesa',
    TABLES_CANCEL: 'Cancelar pedido de mesa',
    TABLES_TRANSFER: 'Transferir ou juntar mesas',
    TABLES_REQUEST_BILL: 'Solicitar a conta',
    TABLES_CLOSE: 'Fechar mesa',
  },
  'Cozinha e bar': {
    TABLES_KITCHEN: 'Marcar itens prontos no setor',
    TABLES_PRINT: 'Imprimir pedidos e contas',
  },
  Caixa: {
    CASH_VIEW: 'Consultar caixa',
    CASH_SHIFT: 'Abrir e fechar caixa',
    CASH_PRINT: 'Emitir comprovantes do caixa',
    CASH_SUPPLY: 'Registrar suprimento',
    CASH_WITHDRAW: 'Registrar sangria',
    TABLES_PAYMENT: 'Receber pagamentos',
    TABLES_DISCOUNT: 'Conceder desconto',
  },
  Estoque: { STOCK_VIEW: 'Consultar saldo e mínimo', STOCK_MOVE: 'Registrar entradas e saídas' },
};
export type Options = { allowed: string[]; presets: Record<string, string[]> };
export function PermissionEditor({
  options,
  selected,
  toggle,
  restore,
}: {
  options: Options;
  selected: string[];
  toggle: (p: string) => void;
  restore: () => void;
}) {
  const [q, search] = useState('');
  const normalize = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const visible = Object.entries(groups)
    .map(([group, items]) => ({
      group,
      items: Object.entries(items).filter(
        ([id, label]) =>
          options.allowed.includes(id) && normalize(group + ' ' + label).includes(normalize(q.trim())),
      ),
    }))
    .filter((g) => g.items.length);
  return (
    <fieldset className="space-y-3 rounded-2xl border border-border p-4">
      <legend className="px-2 text-base font-bold">Acessos da equipe</legend>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span aria-live="polite" className="text-sm font-semibold">
          {selected.filter((p) => options.allowed.includes(p)).length} de {options.allowed.length} permissões
        </span>
        <button type="button" className="mf-button" onClick={restore}>
          Restaurar padrão da função
        </button>
      </div>
      <input
        type="search"
        aria-label="Pesquisar permissões"
        className="field"
        placeholder="Pesquisar permissões"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {!options.allowed.includes('TABLES_VIEW') && (
        <p className="text-sm text-text-secondary">
          Para liberar salão e caixa, ative mesas e o app da equipe nas configurações.
        </p>
      )}
      {!visible.length && <p>Nenhum acesso encontrado.</p>}
      {visible.map(({ group, items }) => (
        <section key={group}>
          <h3 className="mb-2 text-sm font-bold">{group}</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {items.map(([id, label]) => (
              <label
                key={id}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-border bg-background p-3 text-sm"
              >
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-primary"
                  checked={selected.includes(id)}
                  onChange={() => toggle(id)}
                />
                {label}
              </label>
            ))}
          </div>
        </section>
      ))}
    </fieldset>
  );
}
