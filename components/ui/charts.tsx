'use client';

import { useId, useMemo, useState } from 'react';
import { EmptyState, Panel } from './dashboard';

type ChartPoint = { label: string; value: number };

export function ChartCard({ title, description, data, format = (value) => value.toLocaleString('pt-BR'), variant = 'bars', className }: {
  title: string; description?: string; data: ChartPoint[]; format?: (value: number) => string; variant?: 'bars' | 'line'; className?: string;
}) {
  const [focused, setFocused] = useState<number>();
  const descriptionId = useId();
  const seriesId = 'mf-series-' + descriptionId.replace(/[^a-zA-Z0-9_-]/g, '');
  const areaId = seriesId + '-area';
  const points = useMemo(() => data.filter(({ value }) => Number.isFinite(value)), [data]);
  const selected = focused === undefined ? undefined : points[focused];
  const maximum = Math.max(1, ...points.map(({ value }) => value));
  const minimum = Math.min(0, ...points.map(({ value }) => value));
  const height = 150;
  const y = (value: number) => 10 + (1 - (value - minimum) / (maximum - minimum)) * (height - 20);
  const dot = (index: number) => (index + .5) * (1000 / points.length);
  const origin = y(0);

  return <Panel title={title} description={description} className={className}>
    {points.length === 0 ? <EmptyState title="Sem dados no período" /> : <>
      <p id={descriptionId} className="mb-1 min-h-5 text-sm tabular-nums text-text-secondary" aria-live="polite">
        {selected ? <><span>{selected.label}</span> <strong className="text-text-primary">{format(selected.value)}</strong></> : 'Selecione um ponto para ver o valor.'}
      </p>
      <div className="mf-chart relative h-36 min-w-0">
        <svg viewBox={`0 0 1000 ${height}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            <linearGradient id={seriesId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--mf-chart-strong)" />
              <stop offset="100%" stopColor="var(--mf-chart-soft)" />
            </linearGradient>
            <linearGradient id={areaId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="var(--mf-chart-area)" stopOpacity=".2" />
              <stop offset="100%" stopColor="var(--mf-chart-area)" stopOpacity=".025" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3].map((row) => <path key={row} d={`M0 ${10 + row * (height - 20) / 3}h1000`} stroke="var(--mf-border)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />)}
          {variant === 'bars' ? points.map((point, index) => {
            const width = Math.min(75, 650 / points.length);
            return <rect key={index} x={dot(index) - width / 2} y={Math.min(origin, y(point.value))} width={width} height={Math.max(1, Math.abs(origin - y(point.value)))} rx={Math.min(6, width / 3)} className="mf-chart-series" fill={focused === index ? 'var(--mf-chart-strong)' : `url(#${seriesId})`} />;
          }) : <>
            {points.length > 1 && <polygon points={`${dot(0)},${origin} ${points.map((point, index) => `${dot(index)},${y(point.value)}`).join(' ')} ${dot(points.length - 1)},${origin}`} fill={`url(#${areaId})`} />}
            <polyline points={points.map((point, index) => `${dot(index)},${y(point.value)}`).join(' ')} fill="none" stroke="var(--mf-chart-strong)" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </>}
        </svg>
        <div className="absolute inset-0 flex" aria-describedby={descriptionId}>
          {points.map((point, index) => <button type="button" key={index} className="mf-chart-hit relative min-w-0 flex-1 rounded-md border-0 bg-transparent focus-visible:outline-offset-[-2px]" aria-label={`${point.label} ${format(point.value)}`} onMouseEnter={() => setFocused(index)} onFocus={() => setFocused(index)} onClick={() => setFocused(index)}>
            {variant === 'line' && <span aria-hidden className={`absolute left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ${focused === index ? 'bg-accent ring-2 ring-primary' : 'bg-primary'}`} style={{ top: `${y(point.value) / height * 100}%` }} />}
          </button>)}
        </div>
      </div>
      <div aria-hidden className="mf-chart-labels flex gap-0.5 text-xs text-text-secondary">{points.map((point, index) => <span key={index} className="min-w-0 flex-1 truncate text-center" title={point.label}>{points.length <= 8 || index === 0 || index === points.length - 1 || index % Math.ceil(points.length / 6) === 0 ? point.label : ''}</span>)}</div>
      <details className="mt-2 text-sm"><summary className="cursor-pointer py-2 font-semibold">Consultar valores do gráfico</summary><dl className="max-h-64 divide-y divide-border overflow-y-auto">{points.map((point,index)=><div key={index} className="flex flex-wrap justify-between gap-2 py-2"><dt className="min-w-0">{point.label}</dt><dd className="font-semibold tabular-nums">{format(point.value)}</dd></div>)}</dl></details>
    </>}
  </Panel>;
}
