import { Pencil } from 'lucide-react';
import { useState } from 'react';
import { BudgetManager, budgetLabel, type BudgetRequest, type BudgetRule } from './budget-manager';
import { PaginatedList } from './pagination';
import { Button } from './vendor/components/ui/button';
import { IconButton } from './vendor/components/ui/icon-button';
import { ProgressBar } from './vendor/components/ui/progress-bar';
import { formatMonthBR } from './wizard-helpers';

export type CategoryBudget = {
  id: number;
  category: string;
  category_name?: string;
  category_id?: number;
  source?: BudgetRule['source'];
  currency: string;
  limit_cents: number;
  spent: number;
};
export function CategoryBudgets({ items, month, currentMonth, initialCurrency, request, onSaved }: {
  items: CategoryBudget[];
  month: string;
  currentMonth: string;
  initialCurrency: string;
  request?: BudgetRequest;
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState<CategoryBudget | 'new'>();
  function close() { setEditing(undefined); }

  return (
    <>
      <div className="budget-heading">
        <h3 id="budgets-title">Budgets · {formatMonthBR(month)}</h3>
        {request && <Button variant="outline" size="sm" onClick={() => setEditing('new')}>Gerenciar orçamentos</Button>}
      </div>
      {!items.length && <p className="budget-caption">No budgets set for this month.</p>}
      {[...new Set(items.map((item) => item.currency))].map((code) => <section key={code} aria-label={`Budgets em ${code}`}>
        <h4 className="currency-section-label">{code}</h4>
        <PaginatedList items={items.filter((item) => item.currency === code)} label={`Páginas de orçamentos em ${code}`}>{(page) => page.map((item) => {
          const money = new Intl.NumberFormat('en', { style: 'currency', currency: item.currency });
          const percentage = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 })
            .format(item.spent / item.limit_cents);
          const remaining = item.limit_cents - item.spent;
          const name = item.category_name ?? item.category;
          const status = remaining < 0 ? `${money.format(-remaining / 100)} acima do limite`
            : remaining === 0 ? 'Limite atingido' : `${money.format(remaining / 100)} disponíveis`;
          return (
            <article className="budget-row" key={(item.source ?? 'legacy') + ':' + item.id}>
              <div className="budget-heading">
                <span><strong>{name}</strong> <small>{item.source ? budgetLabel(item.source) : 'Legado'}</small></span>
                {request && item.category_id && <div className="record-actions">
                  <IconButton size="sm" variant="ghost" title="Editar" onClick={() => setEditing(item)}
                    aria-label={`Editar orçamento de ${name} em ${item.currency}`}><Pencil aria-hidden="true" /></IconButton>
                </div>}
              </div>
              <div className="budget-values">
                <div className="budget-heading budget-caption">
                  <span>{money.format(item.spent / 100)} de {money.format(item.limit_cents / 100)}</span>
                  <strong>{percentage}</strong>
                </div>
                <ProgressBar size="sm" variant={remaining < 0 ? 'destructive' : 'default'}
                  aria-label={`Orçamento de ${name} em ${item.currency}`}
                  aria-valuetext={`${percentage} utilizado. ${status}.`} value={item.spent / item.limit_cents * 100} />
                <p className="budget-caption">{status}</p>
              </div>
            </article>
          );
        })}</PaginatedList>
      </section>)}

      {request && editing && <BudgetManager request={request} currentMonth={currentMonth} referenceMonth={month}
        initialCurrency={editing === 'new' ? initialCurrency : editing.currency}
        category={editing !== 'new' && editing.category_id
          ? { id: editing.category_id, name: editing.category_name ?? editing.category } : undefined}
        close={close} saved={onSaved} />}
    </>
  );
}
