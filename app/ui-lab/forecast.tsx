import { smoothChartLine } from './chart-line';
import { useState } from 'react';
import { CustomSelect } from './vendor/components/ui/select';
type Entry = { date: string; cents: number | null };
type Series = { currency: string; label?: string; opening: number; unknown?: number; entries: Entry[] };
export type ForecastProps = { today: string; end: string; series: Series[]; historical?: boolean; assets?: boolean };

const dayMs = 86_400_000;
const axisDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const detailDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });

export function Forecast({ today, end, series, historical, assets }: ForecastProps) {
  const [currency, setCurrency] = useState('');
  const days = (Date.parse(end) - Date.parse(today)) / dayMs;
  const selected = series.find((item) => (item.label ?? item.currency) === currency) ?? series[0];

  return (
    <>
      <div className="panel-header cash-flow-header">
        <div><h2 id={assets ? "asset-evolution-title" : "month-projection-title"}>{assets ? 'Assets and savings' : historical ? 'Balance over time' : 'Projected balance'}</h2><p>{assets ? 'Savings balances and cumulative property payments' : historical ? 'Actual transactions for the period' : 'Actual balances and expected transactions for the period'}</p></div>
        {selected && <div className="forecast-controls">
          {series.length > 1 && <CustomSelect aria-label={assets ? "Série patrimonial" : "Moeda da projeção"} size="sm" value={selected.label ?? selected.currency}
            options={series.map(({ currency: code, label }) => ({ value: label ?? code, label: label ?? code }))}
            onValueChange={setCurrency} />}
        </div>}
      </div>
      <div className="forecast-content">
        {selected ? <ForecastChart key={(selected.label ?? selected.currency) + ':' + days + ':' + today}
          {...selected} today={today} days={days} /> : <p className="empty">{assets ? 'Mark an account as savings in Accounts to track its balance here.' : 'Adicione uma conta para visualizar a projeção.'}</p>}
      </div>
      {assets && <p className="forecast-note">Mark savings accounts in Accounts. The property chart uses payments recorded on the statement.</p>}
    </>
  );
}

function ForecastChart({ currency, label, opening, entries, today, days, unknown: outsideUnknown }: Series & { today: string; days: number }) {
  const [cursor, setCursor] = useState<number>();
  const origin = Date.parse(today);
  const changes = new Map<number, number>();
  let unknown = Boolean(outsideUnknown);
  for (const entry of entries) {
    const offset = (Date.parse(entry.date) - origin) / dayMs;
    if (offset < 0 || offset > days) continue;
    if (entry.cents === null) unknown = true;
    else changes.set(offset, (changes.get(offset) || 0) + entry.cents);
  }
  let balance = opening;
  const balances = Array.from({ length: days + 1 }, (_, index) => {
    balance += changes.get(index) || 0;
    return balance;
  });
  const low = balances.reduce((min, value) => Math.min(min, value), opening);
  const high = balances.reduce((max, value) => Math.max(max, value), opening);
  const x = (index: number) => index / Math.max(days, 1) * 600;
  const y = (value: number) => low === high ? 80 : 145 - (value - low) / (high - low) * 125;
  const path = smoothChartLine(balances, x, y) + ' H600';
  const money = new Intl.NumberFormat('en', { style: 'currency', currency });
  const date = (offset: number) => new Date(origin + offset * dayMs);
  const index = cursor ?? days;

  return (
    <>
      <div className="forecast-totals">
        <span>{label ? 'Antes do período' : 'Opening balance'} <strong>{money.format(opening / 100)}</strong></span>
        <span>{label ? 'No fim do período' : 'Closing balance'} <strong>{money.format(balance / 100)}</strong></span>
      </div>
      <div className="forecast-plot" role="slider" tabIndex={0} aria-label={`Consultar saldo projetado em ${currency} por data`}
        aria-valuemin={0} aria-valuemax={days} aria-valuenow={index}
        aria-valuetext={`${detailDate.format(date(index))}, ${money.format(balances[index] / 100)}`}
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          setCursor(Math.min(days, Math.max(0, Math.round((event.clientX - bounds.left) / bounds.width * days))));
        }}
        onPointerLeave={() => setCursor(undefined)}
        onBlur={() => setCursor(undefined)}
        onKeyDown={(event) => {
          const steps: Record<string, number> = { ArrowLeft: index - 1, ArrowDown: index - 1,
            ArrowRight: index + 1, ArrowUp: index + 1, Home: 0, End: days };
          if (!(event.key in steps)) return;
          event.preventDefault();
          setCursor(Math.min(days, Math.max(0, steps[event.key])));
        }}>
        <svg viewBox="0 0 600 160" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id={label ? "asset-fill" : "forecast-fill"} x2="0%" y2="100%"><stop stopColor="currentColor" stopOpacity=".23" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
          {[20, 60, 100, 140].map((level) =>
            <line key={level} className="dashboard-chart-guide" x1={0} x2={600} y1={level} y2={level} />)}
          <path d={`${path} V160 H0 Z`} fill={label ? "url(#asset-fill)" : "url(#forecast-fill)"} />
          <path d={path} className="forecast-line" />
          {cursor !== undefined && <line className="forecast-guide" x1={x(index)} x2={x(index)}
            y1={y(balances[index])} y2={160} />}
        </svg>
        {cursor !== undefined && <>
          <span className="forecast-dot" style={{ left: `${index / Math.max(days, 1) * 100}%`, top: `${y(balances[index]) / 160 * 100}%` }} />
          <div className="forecast-tooltip" style={{ left: `${Math.max(20, Math.min(80, index / Math.max(days, 1) * 100))}%` }}>
            <strong>{money.format(balances[index] / 100)}</strong><span>{detailDate.format(date(index))}</span>
          </div>
        </>}
      </div>
      <div className="forecast-axis"><span>{axisDate.format(date(0))}</span>{days > 1 && <span>{axisDate.format(date(Math.round(days / 2)))}</span>}
        {days > 0 && <span>{axisDate.format(date(days))}</span>}</div>
      {unknown ? <p className="forecast-note">Há previsões com valor a definir fora do cálculo.</p>
        : !changes.size && <p className="forecast-note">Nenhuma movimentação neste período.</p>}
    </>
  );
}
