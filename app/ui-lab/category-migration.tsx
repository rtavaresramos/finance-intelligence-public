import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { BudgetRequest } from './budget-manager';
import type { Category } from './category-catalog';
import { RecordDialog } from './record-dialog';
import { Button } from './vendor/components/ui/button';
import { formatCents, formatMonthBR } from './wizard-helpers';

type Issue = {
  source_table: string; source_id: number; reason: string; category: string | null; kind: Category['kind'];
  month?: string; currency?: string; limit_cents?: number;
};
const endpoint = '/api/category-catalog/migration-issues';
const sources: Record<string, string> = {
  movements: 'Lançamento', recurring_income: 'Recorrência', credit_plans: 'Crédito',
  card_charges: 'Compra de cartão', card_recurring: 'Assinatura de cartão', category_budgets: 'Orçamento',
};
const reasons: Record<string, string> = {
  ambiguous_name: 'Nome ambíguo', invalid_assignment: 'Categoria inválida', reserved_name: 'Nome reservado',
  budget_collision: 'Limites em conflito', budget_schedule_collision: 'Já existe limite recorrente no mês',
};

export function CategoryMigration({ request, categories, onResolved }: {
  request: BudgetRequest; categories: Category[]; onResolved: () => void;
}) {
  const [items, setItems] = useState<Issue[]>([]);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<Issue>();
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    request<{ items: Issue[] }>(endpoint, { signal: controller.signal })
      .then(({ items }) => { if (!controller.signal.aborted) setItems(items); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [request, revision]);
  const choices = categories.filter((row) => !row.archived_at && row.kind === selected?.kind)
    .map((row) => ({ value: String(row.id), label: row.name }));
  if (selected?.source_table === 'category_budgets') {
    choices.push({ value: 'history', label: 'Manter somente no histórico' });
  }

  function describe(row: Issue) {
    return [sources[row.source_table] + ' #' + row.source_id, row.category?.trim() || 'Sem nome',
      row.month && formatMonthBR(row.month.slice(0, 7)),
      row.limit_cents !== undefined && row.currency && formatCents(row.limit_cents, row.currency),
      reasons[row.reason]].filter(Boolean).join(' · ');
  }

  return <>
    {error && <p role="alert">Não foi possível consultar as pendências de migração. <Button size="sm" variant="outline"
      onClick={() => setRevision((value) => value + 1)}>Tentar novamente</Button></p>}
    {items.length > 0 && <section className="mt-4">
      <h2 className="font-display font-semibold">Pendências de migração</h2>
      <ul className="grid gap-2">{items.map((row) => <li key={row.source_table + ':' + row.source_id}
        className="flex flex-wrap items-center justify-between gap-2">
        <span>{describe(row)}</span>
        <Button size="sm" variant="outline" onClick={() => setSelected(row)} aria-label={`Revisar ${describe(row)}`}>Revisar</Button>
      </li>)}</ul>
    </section>}
    {selected && <RecordDialog title="Revisar categoria legada"
      description={describe(selected) + '. Escolha a categoria que corresponde ao registro.'}
      fields={[{ name: 'resolution', label: 'Classificação', options: choices }]} confirmSummary
      confirmLabel="Salvar classificação" close={() => setSelected(undefined)}
      save={async ({ resolution }) => {
        await request(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source_table: selected.source_table, source_id: selected.source_id,
            ...(resolution === 'history' ? { history_only: true } : { category_id: Number(resolution) }) }) });
        setItems((current) => current.filter((row) =>
          row.source_table !== selected.source_table || row.source_id !== selected.source_id));
        onResolved();
        toast.success('Pendência revisada.');
      }} />}
  </>;
}
