export { mountCardProfiles } from './credit-cards';
import { SegmentedControl, SegmentedControlList, SegmentedControlTrigger } from './vendor/components/ui/segmented-control';
import { NavbarActions, type DailyReminder } from './navbar-actions';
import { Toaster, toast } from 'sonner';
import type { ComponentProps } from 'react';
import { installFavicon } from './favicon';
import { CursorDot } from './vendor/components/ui/cursor-dot';
import { PeriodFilter, type DateRange } from './period-filter';
import { CreditAgenda, CreditEditor, CreditPayment, type CreditProps } from './credit-agenda';
import { Forecast, type ForecastProps } from './forecast';
import { RecordDialog, type RecordDialogProps } from './record-dialog';
import type { MonthlyInsights } from './category-insight';
import { CategoryCatalog } from './category-catalog';
import { PageSkeleton, SkeletonRows } from './loading-skeleton';
import { CategoryBudgets } from './category-budgets';
import { effectiveBudgets } from './budget-manager';
import { ProgressBar } from './vendor/components/ui/progress-bar';
import { ArrowDownRight, ArrowUpRight, Search, Wallet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import { CashFlow, type CashFlowProps } from './cash-flow';
import { AuditLog } from './audit-log';
import { QuickActions } from './quick-actions';
import { QuickAddPicker } from './quick-add-picker';
import { AgendaPreview, IncomeAgenda, IncomeForm, type AgendaItem, type PayAgendaCard, type Series } from './income-agenda';
import { Editor, type Account, type Draft } from './editor';
import { Checkbox } from './vendor/components/ui/checkbox';
import { CustomSelect } from './vendor/components/ui/select';
import { Button } from './vendor/components/ui/button';
import { MetricCard } from './vendor/components/ui/metric-card';
import { Popover, PopoverContent, PopoverTrigger } from './vendor/components/ui/popover';
import { SearchInput } from './vendor/components/ui/search-input';

const referenceDateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' });
type Metric = {
  name: 'wallet' | 'income' | 'expense';
  title: string;
  value: string;
  label: string;
  detail?: { label: string; value: string };
  trend?: { value: string; direction: 'up' | 'down' | 'neutral'; label: string };
};

const icons = { wallet: Wallet, income: ArrowDownRight, expense: ArrowUpRight };

function TransactionSearch({ onSearch }: { onSearch: (query: string) => void }) {
  const [value, setValue] = useState('');
  function update(query: string) {
    setValue(query);
    onSearch(query);
  }

  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  const shortcut = mac ? '⌘K' : 'Ctrl+K';

  useEffect(() => {
    function openSearch(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      if (input.current) input.current.focus();
      else setOpen(true);
    }
    window.addEventListener('keydown', openSearch);
    return () => window.removeEventListener('keydown', openSearch);
  }, []);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Search transactions" aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'}
          className="flex h-9 w-full items-center justify-between gap-2 rounded-xl border border-hairline bg-secondary/40 px-3 text-xs text-muted-foreground transition-fast hover:border-foreground/20 hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="flex min-w-0 items-center gap-2">
            <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="truncate">{value || 'Search transactions…'}</span>
          </span>
          <kbd className="hidden lg:inline-flex shrink-0 rounded border border-hairline bg-background/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">{shortcut}</kbd>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={8} className="navbar-search-panel" aria-label="Busca de lançamentos"
        onOpenAutoFocus={(event) => { event.preventDefault(); input.current?.focus(); }}>
        <SearchInput ref={input} aria-label="Search transactions" placeholder="Search transactions…"
          value={value} onChange={(event) => update(event.target.value)} onClear={() => update('')}
          onKeyDown={(event) => { if (event.key === 'Enter') setOpen(false); }} />
      </PopoverContent>
    </Popover>
  );
}

type PropertyReminder = {
  id: number; installment_number: number; account_name: string; remaining_cents: number | null; currency: string;
};

function PropertyTabs() {
  const tabs = [
    { value: 'due', label: 'Property installments' },
    { value: 'history', label: 'Payment history' },
  ];
  return <SegmentedControl defaultValue="due" onValueChange={(value) => {
    for (const tab of tabs) {
      document.getElementById(`property-${tab.value}-tabpanel`)!.hidden = tab.value !== value;
    }
  }}>
    <SegmentedControlList aria-label="Property payments">
      {tabs.map(({ value, label }) => <SegmentedControlTrigger key={value} value={value}
        id={`property-${value}-tab`} aria-controls={`property-${value}-tabpanel`}>{label}</SegmentedControlTrigger>)}
    </SegmentedControlList>
  </SegmentedControl>;
}

export function mountUiLab(actions: {
  search: (query: string) => void;
  demo: () => void;
  exitDemo: () => void;
  newEntry: (type: Draft['type'], restoreFocus: () => void, onBackToPicker?: () => void) => void;
  toggleOverviewValues: () => void;
  agendaSaved: () => void;
  creditSaved: () => void;
  paymentSaved: (expense: boolean) => void;
  refreshDaily: () => void;
  reviewProperty: (row: PropertyReminder) => void;
  assistantActivity: (saved: boolean) => void;
  date: (range: DateRange | null) => void;
  currency: (value: string) => void;
  transfers: (visible: boolean) => void;
}) {
  const root = (id: string) => createRoot(document.getElementById(id)!);
  installFavicon();
  root('cursor-dot-root').render(<CursorDot variant="agent" />);
  root('property-tab-controls').render(<PropertyTabs />);
  root('notifications-root').render(<Toaster theme="dark" richColors closeButton expand
    position="bottom-left" mobileOffset={{ bottom: 72, left: 12, right: 12 }} toastOptions={{ closeButtonAriaLabel: 'Close notification' }}
    containerAriaLabel="Notifications" />);
  const pageSkeleton = root('page-skeleton');
  const movementSkeleton = root('movement-skeleton');
  const metrics = root('metrics');
  const forecast = root('month-projection');
  const assets = root('asset-chart');
  const credit = root('credit-agenda');
  const propertyProgress = root('property-progress');
  const categories = root('category-catalog');
  const budgets = root('category-budgets');
  const chart = root('cash-flow');
  const navbar = root('navbar-actions');
  const quickActions = root('quick-actions-root');
  const filters = root('finance-filters');
  const transactionFilters = root('transaction-filters');
  const audit = root('audit');
  const agenda = root('income-agenda');
  const agendaPreview = root('agenda-preview');
  const editor = root('finance-editor-root');
  let editorKey = 0;
  let reminders: DailyReminder[] | undefined;
  let reminderError = false;
  let demonstration = false;
  const renderNavbar = () => navbar.render(<NavbarActions reminders={reminders} failed={reminderError}
    preview={demonstration} onRefresh={actions.refreshDaily}
    onDemo={demonstration ? actions.exitDemo : actions.demo} />);

  root('transaction-search').render(<TransactionSearch onSearch={actions.search} />);
  root('exit-demo-action').render(
    <Button variant="outline" size="sm" onClick={actions.exitDemo}>Return to my data</Button>,
  );

  return {
    notify(message: string, type: 'success' | 'error' | 'warning' | 'info') {
      toast[type](message);
    },
    dismissDaily() {
      reminders = undefined;
      reminderError = false;
      renderNavbar();
    },
    dailyFailed() {
      reminderError = true;
      renderNavbar();
    },
    renderDaily(due: {
      date: string; recurring: Series[]; property_due?: PropertyReminder[];
      installments: Pick<ComponentProps<typeof CreditPayment>, 'plan' | 'installment'>[];
    }, accounts: Account[]) {
      const close = () => editor.render(null);
      const saved = (expense: boolean, id: string) => {
        reminders = reminders?.filter((item) => item.id !== id);
        renderNavbar();
        close();
        actions.paymentSaved(expense);
      };
       const amount = (cents: number | null, currency: string) => cents == null ? 'Amount to be determined' :
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(cents / 100);
      reminders = [
        ...(due.property_due || []).map((row) => ({
          id: `property:${row.id}`, title: `Property · installment ${row.installment_number}`,
          kind: 'Payment', amount: amount(row.remaining_cents, row.currency),
          review: () => actions.reviewProperty(row),
        })),
        ...due.recurring.map((series) => {
          const expense = series.direction === 'expense';
          const id = `series:${series.id}:${series.next_on}`;
          return {
            id, title: series.name, amount: amount(series.expected_cents, series.currency),
            kind: expense ? 'Payment' : 'Receipt',
            review: () => editor.render(<IncomeForm key={++editorKey} selection={{ mode: 'receipt', series }}
              accounts={accounts} close={close} saved={() => saved(expense, id)} />),
          };
        }),
        ...due.installments.map(({ plan, installment }) => {
          const id = `credit:${plan.id}:${installment.number}`;
          return {
           id, title: `${plan.name} · installment ${installment.number}`,
            amount: amount(installment.cents, plan.currency), kind: 'Installment payment',
            review: () => editor.render(<CreditPayment key={++editorKey} plan={plan} installment={installment}
              today={due.date} onClose={close} onSaved={() => saved(true, id)} />),
          };
        }),
      ];
      reminderError = false;
      renderNavbar();
    },
    commitFrame: flushSync,
    renderPageSkeleton(page?: string) {
      pageSkeleton.render(page ? <PageSkeleton page={page} /> : null);
    },
    renderMovementSkeleton(visible: boolean) {
      movementSkeleton.render(visible ? <SkeletonRows /> : null);
    },
    renderCategories(visible: boolean, preview: boolean, request: Parameters<typeof CategoryCatalog>[0]['request'], currentMonth: string, initialCurrency: string, insights: MonthlyInsights | undefined, refreshInsights: () => void, insightsFailed: boolean) {
      categories.render(!visible ? null
        : <CategoryCatalog request={request} currentMonth={currentMonth} initialCurrency={initialCurrency} insights={insights} refreshInsights={refreshInsights} insightsFailed={insightsFailed} />);
    },
    effectiveBudgets,
    renderBudgets(props: Parameters<typeof CategoryBudgets>[0]) {
      budgets.render(<CategoryBudgets key={props.month + props.initialCurrency} {...props} />);
    },
    renderPropertyProgress(progress: { count: number; total: number; percentage: string } | null) {
      propertyProgress.render(progress && (
        <>
          <div className="property-progress-label">
          <span>{progress.count} of {progress.total} installments paid</span>
            <strong>{progress.percentage}</strong>
          </div>
          <ProgressBar size="sm" value={progress.total ? progress.count / progress.total * 100 : 0}
            aria-label="Purchase progress" aria-valuetext={`${progress.count} of ${progress.total} installments paid`} />
        </>
      ));
    },
    renderAgendaPreview(visible: boolean, rows: AgendaItem[] | undefined, preview: boolean, failed: boolean, accounts: Account[], onPayCard: PayAgendaCard) {
      agendaPreview.render(visible ? <AgendaPreview rows={rows} preview={preview} failed={failed} accounts={accounts} onSaved={actions.agendaSaved} onPayCard={onPayCard} /> : null);
    },
    renderAgenda(visible: boolean, accounts: Account[], rows: AgendaItem[] | undefined, preview: boolean, range: DateRange | null, currency: string, failed: boolean) {
      agenda.render(visible ? <IncomeAgenda accounts={accounts} rows={rows} preview={preview} range={range} currency={currency} failed={failed} onSaved={actions.agendaSaved} /> : null);
    },
    renderAudit(version: number, range: DateRange | null, preview = false, demoEvents: ComponentProps<typeof AuditLog>['demoEvents'] = []) {
      audit.render(<AuditLog version={version} range={range} preview={preview} demoEvents={demoEvents} />);
    },
    renderActions(preview: boolean, ready: boolean, hideOverviewValues: boolean, accounts: Account[], cards: CreditProps['cards']) {
      demonstration = preview;
      renderNavbar();
      const openQuickAdd = (restoreFocus: () => void) => {
        const close = () => editor.render(null);
        const reopen = () => openQuickAdd(restoreFocus);
        editor.render(
          <QuickAddPicker
            key={++editorKey}
            hasAccounts={accounts.length > 0}
            onClose={close}
            restoreFocus={restoreFocus}
            onSelect={(type) => {
              if (type === 'account' || type === 'movement') {
                actions.newEntry(type, restoreFocus, reopen);
              } else if (type === 'credit') {
                editor.render(<CreditEditor key={++editorKey} accounts={accounts} cards={cards} today={referenceDateFormat.format(new Date())}
                  onClose={close} onBackToPicker={reopen} restoreFocus={restoreFocus} onSaved={() => {
                    close();
                    actions.creditSaved();
                  }} />);
              } else {
                editor.render(<IncomeForm key={++editorKey} selection={type === 'recurring' ? { mode: 'create' } : { mode: 'receipt' }}
                  accounts={accounts} close={close} onBackToPicker={reopen} restoreFocus={restoreFocus} saved={() => {
                    close();
                    actions.agendaSaved();
                  }} />);
              }
            }}
          />,
        );
      };
      quickActions.render(
        <QuickActions canAdd={ready && !preview} onOpenAdd={openQuickAdd}
          onAssistantActivity={actions.assistantActivity} preview={preview}
          hideOverviewValues={hideOverviewValues} onToggleOverviewValues={actions.toggleOverviewValues} />,
      );
    },
    renderFilters(page: string, range: DateRange | null, fallback: DateRange, currency: string, currencies: string[], showTransfers: boolean) {
      filters.render(<PeriodFilter key={page} range={range} fallback={fallback} currency={currency}
        currencies={currencies} onApply={actions.date} onCurrency={actions.currency} />);
      transactionFilters.render(
        <label className="transfer-toggle" htmlFor="show-transfers">
          <Checkbox id="show-transfers" checked={showTransfers}
            onCheckedChange={(checked) => actions.transfers(checked === true)} />
          Include transfers
        </label>,
      );
    },
    openRecordDialog(props: RecordDialogProps) {
      editor.render(<RecordDialog key={++editorKey} {...props} />);
    },
    openEditor(draft: Draft) {
      editor.render(<Editor key={++editorKey} {...draft} />);
    },
    renderCashFlow(props: CashFlowProps) {
      chart.render(<CashFlow {...props} />);
    },
    renderCredit(props: CreditProps | null) { credit.render(props && <CreditAgenda {...props} />); },
    renderAssets(props: ForecastProps) { assets.render(<Forecast {...props} assets />); },
    renderForecast(props: ForecastProps | null) { forecast.render(props && <Forecast {...props} />); },
    renderMetrics(groups: { currency: string; metrics: Metric[] }[]) {
      metrics.render(groups.map(({ currency, metrics: items }) => (
        <section className="currency-metrics" key={currency} aria-label={`Resumo em ${currency}`}>
          {groups.length > 1 && <h3 className="currency-section-label">{currency}</h3>}
          <div className="metrics">{items.map(({ name, title, value, label, trend, detail }) => {
        const Icon = icons[name];
        return (
          <MetricCard
            key={name}
            title={title}
            value={value}
            valueLabel={label}
            valueDetail={detail && <span className="metric-income-expected">
              {detail.label} <strong>{detail.value}</strong>
            </span>}
            trend={trend}
            icon={<Icon className={name === 'expense' ? 'size-5 text-destructive' : 'size-5 text-primary'} aria-hidden="true" />}
            variant={name === 'wallet' ? 'hero' : 'secondary'}
            className={`finance-metric finance-metric-${name} min-w-0`}
          />
        );
      })}</div>
        </section>
      )));
    },
  };
}

export { smoothChartLine } from './chart-line';
