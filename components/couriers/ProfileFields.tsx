import { Plus, Trash2 } from 'lucide-react';
export const methods: Record<string, string> = {
  FIXED: 'Fixo por entrega',
  DISTRICT: 'Por bairro',
  PERCENT: 'Percentual da taxa',
  DAILY: 'Diária fixa',
  MIXED: 'Diária + entrega',
  MANUAL: 'Repasse manual',
};
export const initial = {
  whatsapp: '',
  photo: '',
  vehicle: 'Moto',
  plate: '',
  pix: '',
  limit: 1,
  pay: 'FIXED',
  fixed: 0,
  daily: 0,
  bps: 0,
  districts: [] as { name: string; cents: number }[],
};
export type Profile = typeof initial;
export function ProfileFields({ value: p, change }: { value: Profile; change: (next: Profile) => void }) {
  const amount = (field: 'fixed' | 'daily' | 'bps', label: string) => (
    <label>
      {label}
      <input
        className="field"
        type="number"
        min="0"
        max={field === 'bps' ? 100 : 100000}
        step="0.01"
        required
        defaultValue={p[field] / 100}
        onChange={(e) => change({ ...p, [field]: Math.round(100 * Number(e.target.value)) })}
      />
    </label>
  );
  return (
    <fieldset className="grid gap-3 rounded-xl border border-border p-4 text-sm font-semibold sm:grid-cols-2">
      <legend className="px-2">Dados do entregador</legend>
      {(
        [
          ['whatsapp', 'WhatsApp'],
          ['photo', 'URL da foto (HTTPS)'],
          ['vehicle', 'Veículo'],
          ['plate', 'Placa'],
          ['pix', 'Chave Pix'],
        ] as const
      ).map(([key, label]) => (
        <label key={key}>
          {label}
          <input
            type={key === 'photo' ? 'url' : 'text'}
            className="field"
            value={p[key] ?? ''}
            onChange={(e) => change({ ...p, [key]: e.target.value })}
          />
        </label>
      ))}
      <label>
        Entregas simultâneas
        <input
          className="field"
          type="number"
          required
          min="1"
          max="30"
          value={p.limit || ''}
          onChange={(e) => change({ ...p, limit: Number(e.target.value) })}
        />
      </label>
      <label>
        Remuneração
        <select className="field" value={p.pay} onChange={(e) => change({ ...p, pay: e.target.value })}>
          {Object.entries(methods).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {['FIXED', 'MIXED'].includes(p.pay) && amount('fixed', 'Por entrega (R$)')}
      {['DAILY', 'MIXED'].includes(p.pay) && amount('daily', 'Diária (R$)')}
      {p.pay === 'PERCENT' && amount('bps', 'Percentual da taxa (%)')}
      {p.pay === 'DISTRICT' && (
        <div className="space-y-2 sm:col-span-2">
          {p.districts.map((d, i) => (
            <div className="flex items-center gap-2" key={i}>
              <input
                aria-label="Bairro"
                className="field"
                placeholder="Bairro"
                required
                value={d.name}
                onChange={(e) =>
                  change({
                    ...p,
                    districts: p.districts.map((a, n) => (n === i ? { ...a, name: e.target.value } : a)),
                  })
                }
              />
              <input
                aria-label="Valor por bairro (R$)"
                type="number"
                className="field"
                min="0"
                step="0.01"
                required
                value={d.cents / 100}
                onChange={(e) =>
                  change({
                    ...p,
                    districts: p.districts.map((a, n) =>
                      n === i ? { ...a, cents: Math.round(100 * Number(e.target.value)) } : a,
                    ),
                  })
                }
              />
              <button
                className="mf-button"
                aria-label="Excluir bairro"
                type="button"
                onClick={() => change({ ...p, districts: p.districts.filter((_, n) => n !== i) })}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
          <button
            className="mf-button"
            type="button"
            onClick={() => change({ ...p, districts: [...p.districts, { name: '', cents: 0 }] })}
          >
            <Plus size={16} /> Bairro e valor em R$
          </button>
        </div>
      )}
      <p className="font-normal text-text-secondary sm:col-span-2">
        O entregador acessa apenas suas corridas, as ofertas da loja e seus ganhos. A diária é registrada na
        primeira entrega concluída do dia.
      </p>
    </fieldset>
  );
}
