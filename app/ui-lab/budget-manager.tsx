import { useEffect, useState, type FormEvent } from 'react';
import type { Category } from './category-catalog';
import { Button } from './vendor/components/ui/button';
import { Input } from './vendor/components/ui/input';
import { MultiStepModal } from './vendor/components/ui/multi-step-modal';
import { CustomSelect } from './vendor/components/ui/select';
import { formatCents, formatMonthBR } from './wizard-helpers';

export const budgetCurrencies = ['EUR', 'BRL', 'USD', 'GBP', 'CHF'];
export type BudgetRule = {
  id: number; category_id: number; category: string; category_key: string;
  month: string; currency: string; limit_cents: number | null; source: 'one_off' | 'recurring';
};
export type BudgetState = {
  rules: BudgetRule[];
  conflicts: { id: number; month: string; currency: string; category: string; limit_cents: number }[];
};
export type BudgetRequest = <Result>(path: string, options?: RequestInit) => Promise<Result>;

const endpoint = '/api/budget-limits';
export const budgetLabel = (source?: BudgetRule['source']) => source === 'recurring' ? 'Recurring' : 'One-off';

export function effectiveBudgets(rules: BudgetRule[], month: string) {
  const target = month + '-01';
  const recurring = new Map<string, BudgetRule>();
  const overrides = new Map<string, BudgetRule>();
  for (const row of rules) {
    const key = row.category_id + ':' + row.currency;
    if (row.source === 'one_off') {
      if (row.month === target) overrides.set(key, row);
    } else if (row.month <= target && row.month > (recurring.get(key)?.month ?? '')) {
      recurring.set(key, row);
    }
  }
  for (const [key, row] of overrides) recurring.set(key, row);
  return [...recurring.values()].flatMap((row) => row.limit_cents === null
    ? [] : [{ ...row, month: target, limit_cents: row.limit_cents }]);
}

export function useBudgetState(request: BudgetRequest, revision: number) {
  const [state, setState] = useState<BudgetState>();
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    request<BudgetState>(endpoint, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setState(data); })
  .catch(() => { if (!controller.signal.aborted) setError('Could not load budgets.'); });
    return () => controller.abort();
  }, [request, revision]);
  return { state, error };
}

const actions = [
  { value: 'one_off', label: 'Set one-off limit' },
  { value: 'recurring', label: 'Set recurring limit' },
  { value: 'end', label: 'End recurrence' },
  { value: 'remove_one_off', label: 'Remove one-off limit' },
  { value: 'cancel_change', label: 'Cancel scheduled adjustment' },
];
const monthOption = (value: string) => ({ value, label: value });
function followingMonth(month: string) {
  const [year, number] = month.split('-').map(Number);
  return `${year + (number === 12 ? 1 : 0)}-${String(number % 12 + 1).padStart(2, '0')}`;
}

export function BudgetManager({ request, currentMonth, referenceMonth, initialCurrency, category, close, saved }: {
  request: BudgetRequest; currentMonth: string; referenceMonth: string; initialCurrency: string;
  category?: { id: number; name: string }; close: () => void; saved: () => void;
}) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState(category ? String(category.id) : '');
  const [currency, setCurrency] = useState(initialCurrency || 'EUR');
  const [operation, setOperation] = useState('one_off');
  const [month, setMonth] = useState(referenceMonth);
  const [draftAmount, setDraftAmount] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { state, error: loadError } = useBudgetState(request, 0);
  useEffect(() => {
    if (category) return;
    const controller = new AbortController();
    request<{ items: Category[] }>('/api/category-catalog', { signal: controller.signal })
      .then(({ items }) => { if (!controller.signal.aborted) setCategories(items.filter((row) => row.kind === 'expense')); })
      .catch(() => { if (!controller.signal.aborted) setError('Could not load categories.'); });
    return () => controller.abort();
  }, [category, request]);

  const oneOff = operation === 'one_off' || operation === 'remove_one_off';
  const setting = operation === 'one_off' || operation === 'recurring';
  const available = (state?.rules ?? []).filter((rule) => rule.category_id === Number(categoryId) && rule.currency === currency);
  const existing = available.find((rule) => rule.month === month + '-01' && rule.source === (oneOff ? 'one_off' : 'recurring'));
  const amount = draftAmount ?? (existing?.limit_cents ? (existing.limit_cents / 100).toFixed(2) : '');
  const cancelling = operation === 'cancel_change';
  const removable = operation === 'remove_one_off' ? Boolean(existing) : !cancelling || Boolean(existing?.limit_cents);
  const effective = effectiveBudgets(available, referenceMonth)[0];
  const scheduled = available.filter((rule) => rule.source === 'recurring' && rule.month >= currentMonth + '-01');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !categoryId || !month || !removable || !state) return;
    setBusy(true);
    setError('');
    try {
      await request(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operation, category_id: Number(categoryId), currency, month, amount, replace_id: existing?.id }) });
      saved();
      close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save the budget.');
    } finally {
      setBusy(false);
    }
  }

  return <MultiStepModal open onOpenChange={(open) => { if (!open && !busy) close(); }}
    title={category ? 'Budget for ' + category.name : 'Manage budget'}
    description="Manage monthly limits by category and currency."
    step={1} totalSteps={1} stepKey="category-budget"
    primaryLabel={busy ? 'Saving…' : actions.find((action) => action.value === operation)?.label}
    primaryType="submit" onFormSubmit={submit} busy={busy} dirty={draftAmount !== undefined}
    primaryDisabled={!state || !categoryId || !month || !removable}
    error={error || loadError}>
    {!category && <div className="editor-field">
      <label htmlFor="limit-category">Category</label>
      <CustomSelect id="limit-category" value={categoryId} options={categories.map((row) => ({
        value: String(row.id), label: row.name + (row.archived_at ? ' (archived)' : ''),
      }))} onValueChange={(value) => { setCategoryId(value); setDraftAmount(undefined); }}
      disabled={!categories.length} placeholder="Select an expense category" />
    </div>}
    <div className="editor-field">
      <label htmlFor="limit-currency">Currency</label>
      <CustomSelect id="limit-currency" value={currency} options={budgetCurrencies.map(monthOption)}
        onValueChange={(value) => { setCurrency(value); setDraftAmount(undefined); }} />
    </div>
    {categoryId && state && <p className="budget-caption">
      {formatMonthBR(referenceMonth)} · {effective ? budgetLabel(effective.source) + ' · ' + formatCents(effective.limit_cents, currency) : 'No limit'}
    </p>}
    <div className="editor-field">
      <label htmlFor="limit-operation">Action</label>
      <CustomSelect id="limit-operation" value={operation} options={actions}
        onValueChange={(value) => {
          setOperation(value);
          setMonth(value === 'one_off' || value === 'remove_one_off' ? referenceMonth : followingMonth(currentMonth));
          setDraftAmount(undefined);
          setError('');
        }} />
    </div>
    <div className="editor-field">
      <label htmlFor="limit-month">{oneOff ? 'Limit month' : 'Effective month'}</label>
      <Input id="limit-month" type="month" required min={oneOff ? undefined : currentMonth} value={month}
        onChange={(event) => { setMonth(event.target.value); setDraftAmount(undefined); }} />
    </div>
    {setting && <div className="editor-field">
      <label htmlFor="limit-value">Monthly limit in {currency}</label>
      <Input id="limit-value" inputMode="decimal" required placeholder="0.00" value={amount}
        onChange={(event) => setDraftAmount(event.target.value)} />
    </div>}
    {operation === 'end' && <p className="budget-caption">Adjustments from the selected month onward will be canceled. One-off limits will be kept.</p>}
    {!removable && <p className="budget-caption">No limit or adjustment found for the selected month.</p>}
    {scheduled.length > 0 && <ul aria-label="Scheduled changes" className="mt-4 space-y-2">
      {scheduled.map((rule) => <li key={rule.id} className="flex flex-wrap items-center justify-between gap-2">
        <span>{formatMonthBR(rule.month.slice(0, 7))} · {rule.limit_cents === null ? 'Ended' : formatCents(rule.limit_cents, currency)}</span>
        {rule.limit_cents !== null && <Button type="button" size="sm" variant="outline" onClick={() => {
          setOperation('recurring'); setMonth(rule.month.slice(0, 7)); setDraftAmount(undefined);
        }}>Edit</Button>}
      </li>)}
    </ul>}
  </MultiStepModal>;
}
