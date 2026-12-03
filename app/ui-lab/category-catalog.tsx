import { CreditorSummary } from './category-creditor-history';
import { CategoryDetailsPanel } from './category-details-panel';
import { CategorySkeleton } from './loading-skeleton';
import { categoryGridClass, CategoryGridItem } from './category-grid';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { BudgetManager, budgetCurrencies, effectiveBudgets, useBudgetState } from './budget-manager';
import { CustomSelect } from './vendor/components/ui/select';
import { Input } from './vendor/components/ui/input';
import { CategoryInsight, type MonthlyInsights } from './category-insight';
import { CategoryMigration } from './category-migration';
import { CategoryCard, type CategoryAction } from './category-card';
import { RecordDialog, type RecordDialogProps } from './record-dialog';
import { Button } from './vendor/components/ui/button';
import { Checkbox } from './vendor/components/ui/checkbox';
import {
  SegmentedControl, SegmentedControlContent, SegmentedControlList, SegmentedControlTrigger,
} from './vendor/components/ui/segmented-control';

type Kind = 'expense' | 'income';
export type Category = {
  id: number; kind: Kind; name: string; archived_at: string | null;
  cover_status: 'pending' | 'ready' | 'failed' | 'unavailable'; cover_version: number;
};
type Request = <Result>(path: string, options?: RequestInit) => Promise<Result>;
type Dialog = { action: CategoryAction; row: Category; trigger: HTMLButtonElement | null };

const endpoint = '/api/category-catalog';
const tabs = [
  { value: 'expense', label: 'Expenses' },
  { value: 'income', label: 'Income' },
];
const kinds = [
  { value: 'expense', label: 'Expense' },
  { value: 'income', label: 'Income' },
];
const confirmations = {
  archive: ['Archive category?', 'The category will be removed from new transaction options while its history is kept.', 'Archive'],
  restore: ['Restore category?', 'The category will return to options for new transactions.', 'Restore'],
  delete: ['Delete category?', 'Deletion is permanent and requires the category to have no links.', 'Delete'],
} as const;

export function CategoryCatalog({ request, currentMonth, initialCurrency, insights, refreshInsights, insightsFailed }: {
  request: Request; currentMonth: string; initialCurrency: string;
  insights?: MonthlyInsights; refreshInsights: () => void; insightsFailed: boolean;
}) {
  const [budgetMonth, setBudgetMonth] = useState(currentMonth);
  const [budgetCurrency, setBudgetCurrency] = useState(initialCurrency);
  const [budgetRevision, setBudgetRevision] = useState(0);
  const { state: budgets, error: budgetError } = useBudgetState(request, budgetRevision);
  const limits = new Map(effectiveBudgets(budgets?.rules ?? [], budgetMonth)
    .filter((item) => item.currency === budgetCurrency).map((item) => [item.category_id, item]));
  const activity = insights?.(budgetMonth, budgetCurrency);
  const [kind, setKind] = useState<Kind>('expense');
  const [items, setItems] = useState<Category[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [archived, setArchived] = useState(false);
  const [dialog, setDialog] = useState<Dialog | 'create' | null>(null);
  const [coverRequests, setCoverRequests] = useState<Set<number>>(new Set());
  const createButton = useRef<HTMLButtonElement>(null);
  const archiveFilter = useRef<HTMLButtonElement>(null);
  const pendingCovers = items?.some((row) => row.cover_status === 'pending') ?? false;
  const coverMutation = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    request<{ items: Category[] }>(endpoint, { signal: controller.signal })
      .then(({ items }) => setItems(items))
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [attempt, request]);

  useEffect(() => {
    if (!pendingCovers) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      const mutation = coverMutation.current;
      try {
        const { items: updated } = await request<{ items: Category[] }>(endpoint, { signal: controller.signal });
        if (!controller.signal.aborted && mutation === coverMutation.current) {
          const covers = new Map(updated.map((row) => [row.id, row]));
          setItems((current) => current?.map((row) => {
            const cover = covers.get(row.id);
            return cover && row.cover_status === 'pending' && cover.cover_version >= row.cover_version
              ? { ...row, cover_status: cover.cover_status, cover_version: cover.cover_version }
              : row;
          }));
        }
      } catch {
        // A temporary connection failure leaves the last confirmed cover visible.
      }
      if (!controller.signal.aborted) timer = setTimeout(refresh, 2000);
    }
    timer = setTimeout(refresh, 2000);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [pendingCovers, request]);

  function upsert(row: Category) {
    setItems((current) => {
      const existing = current?.find((item) => item.id === row.id);
      const next = existing && existing.cover_version > row.cover_version
        ? { ...row, cover_version: existing.cover_version, cover_status: existing.cover_status }
        : row;
      return [...(current ?? []).filter((item) => item.id !== row.id), next]
        .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    });
  }

  async function save(values: Record<string, string>) {
    if (!dialog) return;
    const creating = dialog === 'create';
    const path = creating ? endpoint : `${endpoint}/${dialog.row.id}`;
    if (!creating && dialog.action === 'delete') {
      await request(path, { method: 'DELETE' });
      setItems((current) => current?.filter((row) => row.id !== dialog.row.id));
      toast.success('Category deleted.');
      return;
    }
    const body = creating || dialog.action === 'edit' ? values : { archived: dialog.action === 'archive' };
    const row = await request<Category>(path, {
      method: creating ? 'POST' : 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    upsert(row);
    if (creating) setArchived(false);
    setKind(row.kind);
      toast.success(creating ? 'Category created.' : 'Category updated.');
  }

  async function queueCover(id: number) {
    coverMutation.current++;
    setCoverRequests((current) => new Set(current).add(id));
    try {
      const row = await request<Category>(`${endpoint}/${id}/cover`, { method: 'POST' });
      setItems((current) => current?.map((item) => item.id === id && item.cover_version <= row.cover_version
        ? { ...item, cover_version: row.cover_version, cover_status: row.cover_status }
        : item));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not generate the cover.');
    } finally {
      coverMutation.current++;
      setCoverRequests((current) => new Set([...current].filter((item) => item !== id)));
    }
  }

  function closeDialog() {
    const focus = dialog && dialog !== 'create' ? dialog.trigger : createButton.current;
    setDialog(null);
    requestAnimationFrame(() => (focus?.isConnected ? focus : archiveFilter.current)?.focus());
  }

  function dialogProps(): RecordDialogProps | null {
    if (!dialog || (dialog !== 'create' && dialog.action === 'budget')) return null;
    const row = dialog === 'create' ? undefined : dialog.row;
    if (dialog === 'create' || dialog.action === 'edit') {
      return {
        title: row ? 'Edit category' : 'New category',
        description: 'Enter the category name and type.',
        fields: [
          { name: 'name', label: 'Name', value: row?.name },
          { name: 'kind', label: 'Type', options: kinds, value: row?.kind ?? kind },
        ],
        save, close: closeDialog,
      };
    }
    const [title, description, confirmLabel] = confirmations[dialog.action];
    return { title, description, confirmLabel, tone: dialog.action === 'delete' ? 'danger' : 'warning', save, close: closeDialog };
  }
  const form = dialogProps();

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-4">
        <Button ref={createButton} disabled={!items} onClick={() => setDialog('create')}>
          New category
        </Button>
        <label className="flex items-center gap-2">
          <Checkbox ref={archiveFilter} checked={archived} onCheckedChange={(value) => setArchived(value === true)} />
          Archived
        </label>
      </div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="editor-field"><label htmlFor="category-budget-month">Reference month</label>
          <Input id="category-budget-month" type="month" min="1900-01" max="9998-12" value={budgetMonth} onChange={(event) => {
            if (event.target.validity.valid && event.target.value) setBudgetMonth(event.target.value);
          }} />
        </div>
        <div className="editor-field"><label htmlFor="category-budget-currency">Currency</label>
          <CustomSelect id="category-budget-currency" value={budgetCurrency}
            options={budgetCurrencies.map((value) => ({ value, label: value }))} onValueChange={setBudgetCurrency} />
        </div>
      </div>
      {!activity && (insightsFailed
        ? <p role="alert">Could not load totals. <Button size="sm" variant="outline" onClick={refreshInsights}>Try again</Button></p>
        : null)}
      {kind === 'expense' && budgetError && <p role="alert">{budgetError} <Button size="sm" variant="outline"
        onClick={() => setBudgetRevision((previous) => previous + 1)}>Try again</Button></p>}
      <SegmentedControl value={kind} onValueChange={(value) => setKind(value as Kind)}>
        <SegmentedControlList aria-label="Category types">
          {tabs.map(({ value, label }) => (
            <SegmentedControlTrigger key={value} value={value}>{label}</SegmentedControlTrigger>
          ))}
        </SegmentedControlList>
        {tabs.map(({ value, label }) => {
          const rows = items?.filter((row) => row.kind === value && Boolean(row.archived_at) === archived);
          return (
            <SegmentedControlContent key={value} value={value} className="mt-4">
              {failed ? (
                <div className="grid justify-items-start gap-3">
                  <p role="alert">Could not load categories.</p>
                  <Button variant="outline" onClick={() => setAttempt((current) => current + 1)}>
                    Try again
                  </Button>
                </div>
              ) : !rows ? (
                <CategorySkeleton />
              ) : rows.length ? (
                <div aria-label={label} className={`${categoryGridClass} auto-rows-[1px]`}>
                  {rows.map((row) => {
                    const history = activity?.statement(row.id);
                    const insight = activity && <>
                      {history && <CreditorSummary history={history} />}
                      <CategoryInsight name={row.name} kind={row.kind} currency={budgetCurrency}
                      value={activity.categories.get(row.id)} future={activity.future} budget={limits.get(row.id)} />
                    </>;
                    return <CategoryGridItem key={row.id}>
                      <CategoryCard row={row} insight={insight} busy={coverRequests.has(row.id)}
                        details={<CategoryDetailsPanel row={row} activity={activity} month={budgetMonth} currency={budgetCurrency}
                          budget={limits.get(row.id)} failed={insightsFailed} />}
                        onAction={(action, trigger) => setDialog({ action, row, trigger })}
                        onCover={() => void queueCover(row.id)} />
                    </CategoryGridItem>;
                  })}
                </div>
              ) : (
                <p role="status">No {value === 'expense' ? 'expense' : 'income'} categories {archived ? 'archived' : 'registered'}.</p>
              )}
            </SegmentedControlContent>
          );
        })}
      </SegmentedControl>
      <CategoryMigration request={request} categories={items ?? []} onResolved={() => {
        setBudgetRevision((previous) => previous + 1);
        refreshInsights();
      }} />
      {dialog && dialog !== 'create' && dialog.action === 'budget' &&
        <BudgetManager request={request} currentMonth={currentMonth} referenceMonth={budgetMonth}
          initialCurrency={budgetCurrency} category={dialog.row} close={closeDialog}
          saved={() => setBudgetRevision((previous) => previous + 1)} />}
      {form && <RecordDialog {...form} />}
    </>
  );
}
