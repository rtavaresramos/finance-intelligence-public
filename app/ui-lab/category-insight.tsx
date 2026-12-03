import { budgetLabel, type BudgetRule } from './budget-manager';
import { ProgressBar } from './vendor/components/ui/progress-bar';
import { formatCents } from './wizard-helpers';

export type CategoryActivity = {
  realized: number; planned: number; unknown: number; plannedCount: number; previous: number; hasPrevious: boolean;
};
export type CategoryEntry = {
  occurred_on: string; description: string; account_name?: string; cents: number | null;
};
export type CategoryDetails = {
  actual: CategoryEntry[]; forecast: CategoryEntry[];
  months: { month: string; cents: number | null }[];
};
export type CreditorHistory = {
  monthCents: number; totalCents: number; unavailable: boolean;
  rows: { group: number; number: number; paid_on: string; paid_cents: number; property: string; movement_id?: number; scheduled_paid_cents?: number }[];
};
export type MonthlyInsights = (month: string, currency: string) => {
  future: boolean; categories: Map<number, CategoryActivity>; details: (id: number) => CategoryDetails;
  statement: (id: number) => CreditorHistory | undefined;
};
const empty: CategoryActivity = {
  realized: 0, planned: 0, unknown: 0, plannedCount: 0, previous: 0, hasPrevious: false,
};
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' });

export function CategoryInsight({ name, kind, currency, value = empty, future, budget }: {
  name: string; kind: 'expense' | 'income'; currency: string; value?: CategoryActivity; future: boolean;
  budget?: BudgetRule & { limit_cents: number };
}) {
  const money = (cents: number) => formatCents(cents, currency);
  const difference = value.realized - value.previous;
  const change = difference > 0 ? '+' + money(difference) : money(difference);
  const remaining = budget ? budget.limit_cents - value.realized : 0;
  const status = remaining < 0 ? money(-remaining) + ' over limit' : money(remaining) + ' available';
  const usage = budget ? Math.min(100, Math.max(0, value.realized / budget.limit_cents * 100)) : 0;
  return <div className="grid w-full min-w-0 gap-3 [overflow-wrap:anywhere]">
    {!future && <p><small className="block text-muted-foreground">{kind === 'expense' ? 'Actual spend' : 'Received'} · {currency}</small>
      <strong className="font-mono text-base tabular-nums">{money(value.realized)}</strong></p>}
    {(future || value.plannedCount > 0) && <p><small className="block text-muted-foreground">Expected · {currency}</small>
      {(value.plannedCount !== value.unknown || !value.unknown) && <strong className="font-mono tabular-nums">{money(value.planned)}</strong>}
      {value.unknown > 0 && <small className="block">{value.unknown === 1 ? '1 amount to be determined' : `${value.unknown} amounts to be determined`}</small>}
    </p>}
    {budget ? <div className="grid gap-1 border-t border-hairline pt-2 text-xs">
      <span>{budgetLabel(budget.source)} · {money(budget.limit_cents)}</span>
      {!future && <>
        <ProgressBar size="sm" value={usage} variant={remaining < 0 ? 'destructive' : 'default'}
           aria-label={`Budget usage for ${name}`}
           aria-valuetext={`${money(value.realized)} of ${money(budget.limit_cents)}. ${status}.`} />
        <span>{status}</span>
      </>}
    </div> : !future && <p className="border-t border-hairline pt-2 text-xs">
      {value.hasPrevious ? <>{change}{value.previous > 0 && ` (${percent.format(difference / value.previous)})`}
         <small className="block text-muted-foreground">Compared with previous month</small></> : 'No comparison baseline'}
    </p>}
  </div>;
}
