import { CreditorDetails } from './category-creditor-history';
import type { Category } from './category-catalog';
import { CategoryInsight, type CategoryEntry, type MonthlyInsights } from './category-insight';
import type { BudgetRule } from './budget-manager';
import { Card } from './vendor/components/ui/card';
import {
  SidePanelBody, SidePanelContent, SidePanelDescription, SidePanelHeader, SidePanelTitle,
} from './vendor/components/ui/side-panel';
import { PaginatedList } from './pagination';
import { SkeletonRows } from './loading-skeleton';
import { formatCents, formatDateBR, formatMonthBR } from './wizard-helpers';

function SeriesBars({ points, currency, scale }: {
  points: { label: string; cents: number | null }[]; currency: string; scale?: number;
}) {
  const maximum = scale ?? points.reduce((max, point) => Math.max(max, Math.abs(point.cents ?? 0)), 1);
  return <ol className="grid gap-2">
    {points.map(({ label, cents }) => <li key={label} className="grid grid-cols-[4.5rem_minmax(0,1fr)_minmax(4.5rem,auto)] items-center gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span aria-hidden="true" className="overflow-hidden rounded-full bg-secondary/60">
        <span className="block h-2 rounded-full bg-primary/85" style={{ width: `${Math.abs(cents ?? 0) / maximum * 100}%` }} />
      </span>
      <span className="text-right font-mono tabular-nums">{cents === null ? '—' : formatCents(cents, currency)}</span>
    </li>)}
  </ol>;
}

function MonthlyActivity({ rows, currency }: { rows: CategoryEntry[]; currency: string }) {
  const activeDays = new Map<string, number>();
  for (const row of rows) {
    if (row.cents === null) continue;
    activeDays.set(row.occurred_on, (activeDays.get(row.occurred_on) ?? 0) + row.cents);
  }
  const days = [...activeDays].sort(([a], [b]) => a.localeCompare(b));
  const scale = days.reduce((max, [, cents]) => Math.max(max, Math.abs(cents)), 1);
  return days.length
    ? <PaginatedList items={days} pageSize={7} label="Daily activity pages">{(page) =>
        <SeriesBars currency={currency} scale={scale} points={page.map(([date, cents]) => ({ label: date.slice(8) + '/' + date.slice(5, 7), cents }))} />
      }</PaginatedList>
    : <p className="text-sm text-muted-foreground">No actual activity this month.</p>;
}

function Entries({ rows, currency, planned }: { rows: CategoryEntry[]; currency: string; planned?: boolean }) {
  const title = planned ? 'Forecasts for the month' : 'Recorded transactions';
  const ordered = [...rows].sort((a, b) => planned ? a.occurred_on.localeCompare(b.occurred_on)
    : b.occurred_on.localeCompare(a.occurred_on));
  return <Card padding="md" className="grid gap-3">
    <h3 className="font-display font-semibold">{title}</h3>
    {rows.length ? <PaginatedList items={ordered} pageSize={6} label={title}>{(page) =>
      <ul className="divide-y divide-hairline">
        {page.map((row, index) => <li key={index} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2 text-sm">
          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <p className="font-medium">{row.description}</p>
            <small className="text-muted-foreground">{formatDateBR(row.occurred_on)}{row.account_name && ' · ' + row.account_name}</small>
          </div>
           <span className="font-mono tabular-nums">{row.cents === null ? 'To be determined' : formatCents(row.cents, currency)}</span>
        </li>)}
      </ul>
    }</PaginatedList> : <p className="text-sm text-muted-foreground">{planned ? 'No forecasts for this month.' : 'No transactions for this month.'}</p>}
  </Card>;
}

export function CategoryDetailsPanel({ row, activity, month, currency, budget, failed }: {
  row: Category; activity?: ReturnType<MonthlyInsights>; month: string; currency: string;
  budget?: BudgetRule & { limit_cents: number }; failed: boolean;
}) {
  return <SidePanelContent side="right" className="category-detail-panel sm:max-w-xl">
    <SidePanelHeader className="pr-14">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <SidePanelTitle>{row.name}</SidePanelTitle>
        <SidePanelDescription>{formatMonthBR(month)} · {currency} · {row.kind === 'expense' ? 'Expense' : 'Income'}
          {row.archived_at && ' · Archived'}</SidePanelDescription>
      </div>
    </SidePanelHeader>
    <SidePanelBody className="space-y-4">
      {activity ? <DetailContents row={row} activity={activity} currency={currency} budget={budget} />
        : failed ? <p role="alert">Could not load this category’s details.</p>
        : <div aria-busy="true"><SkeletonRows /></div>}
    </SidePanelBody>
  </SidePanelContent>;
}

function DetailContents({ row, activity, currency, budget }: {
  row: Category; activity: ReturnType<MonthlyInsights>; currency: string;
  budget?: BudgetRule & { limit_cents: number };
}) {
  const { actual, forecast, months } = activity.details(row.id);
  const history = activity.statement(row.id);
  return <>
    {history && <CreditorDetails history={history} />}
    <Card padding="md">
      <CategoryInsight name={row.name} kind={row.kind} currency={currency}
        value={activity.categories.get(row.id)} future={activity.future} budget={budget} />
    </Card>
    <Card padding="md" className="grid gap-3">
       <h3 className="font-display font-semibold">{history ? 'Monthly cash flow' : 'Monthly trend'}</h3>
      <SeriesBars currency={currency} points={months.map(({ month, cents }) => ({ label: formatMonthBR(month), cents }))} />
    </Card>
    {!activity.future && <>
      <Card padding="md" className="grid gap-3">
         <h3 className="font-display font-semibold">Daily activity</h3>
        <MonthlyActivity rows={actual} currency={currency} />
      </Card>
      <Entries rows={actual} currency={currency} />
    </>}
    <Entries rows={forecast} currency={currency} planned />
  </>;
}
