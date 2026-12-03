import type { CreditorHistory } from './category-insight';
import { PaginatedList } from './pagination';
import { Card } from './vendor/components/ui/card';
import { formatCents, formatDateBR } from './wizard-helpers';

export function CreditorSummary({ history }: { history: CreditorHistory }) {
  if (history.unavailable) return <small role="status">Creditor statement unavailable</small>;
  return <div className="grid w-full gap-1 border-t border-hairline pt-2 text-xs">
    <span className="text-muted-foreground">Paid in statement this month · BRL</span>
    <strong className="font-mono">{formatCents(history.monthCents, 'BRL')}</strong>
    <span>{formatCents(history.totalCents, 'BRL')} total in statement</span>
  </div>;
}

export function CreditorDetails({ history }: { history: CreditorHistory }) {
  return <Card padding="md" className="grid gap-3">
    <h3 className="font-display font-semibold">Creditor history</h3>
    <CreditorSummary history={history} />
    {!history.unavailable && <>
      <p className="text-sm text-muted-foreground">Creditor settlements and bank debits have separate dates and totals.</p>
      {history.rows.length ? <PaginatedList items={history.rows} pageSize={7} label="Creditor history pages">{(page) =>
        <ul className="divide-y divide-hairline">
          {page.map((row, index) => <li key={index} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-2 text-sm">
            <div>
              <p>{row.group === 1 ? 'Down payment' : `Installment ${row.number}`} · {row.property}</p>
              <small className="text-muted-foreground">{formatDateBR(row.paid_on)} · {row.movement_id || row.scheduled_paid_cents
                ? 'Recorded in cash flow' : 'Not linked to cash flow'}</small>
            </div>
            <span className="font-mono tabular-nums">{formatCents(row.paid_cents, 'BRL')}</span>
          </li>)}
        </ul>
      }</PaginatedList> : <p className="text-sm text-muted-foreground">No settlements through the end of the selected month.</p>}
    </>}
  </Card>;
}
