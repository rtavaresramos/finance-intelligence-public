import { SkeletonRows } from './loading-skeleton';
import { Fragment } from 'react';
import type { DateRange } from './period-filter';
import { Bot, ChevronLeft, ChevronRight, ListFilter, RotateCw, UserRound, Wallet, ReceiptText, Settings2 } from 'lucide-react';
import { useEffect, useState } from 'react';

import { AuditExchange } from './audit-exchange';
import { Badge } from './vendor/components/ui/badge';
import { Button } from './vendor/components/ui/button';
import { Card } from './vendor/components/ui/card';
import { IconButton } from './vendor/components/ui/icon-button';
import { CustomSelect } from './vendor/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './vendor/components/ui/table';

const outcomes = {
  pending: { label: 'Proposal created', variant: 'secondary' },
  confirmed: { label: 'Confirmed by you', variant: 'accent' },
  cancelled: { label: 'Canceled by you', variant: 'outline' },
  failed: { label: 'Failed', variant: 'destructive' },
  answered: { label: 'Answered', variant: 'secondary' },
  updated: { label: 'Edited', variant: 'accent' },
  deleted: { label: 'Deleted', variant: 'destructive' },
  saved: { label: 'Saved', variant: 'accent' },
} as const;
const actionLabels = {
  account: 'Account', movement: 'Transaction', category: 'Category', chat: 'Conversation',
  credit_plan: 'Credit plan', credit_update: 'Credit adjustment', credit_payment: 'Installment payment',
  card_create: 'Card registration', card_update: 'Card update', card_charge: 'Card purchase', card_confirm: 'Statement reconciliation',
  card_pay: 'Statement payment', card_unlink: 'Payment unlink', card_recurring: 'Card subscription', card_update_recurring: 'Card subscription update',
  card_adjust: 'Statement adjustment', card_migrate: 'Standalone statement migration', card_move_charge: 'Cycle change',
  credit_cancel: 'Credit cancellation', property: 'Property', budget: 'Category budget', recurring_expense: 'Recurring expense', recurring_income: 'Recurring income', recurring_income_update: 'Recurring income update',
  recurring_income_receipt: 'Recurring income receipt',
};
const sources = { manual: 'Manual', assistant: 'Assistant', system: 'System' } as const;
const controls = [
  { field: 'source', label: 'Source', options: Object.entries(sources) },
  { field: 'action', label: 'Type', options: Object.entries(actionLabels) },
  { field: 'outcome', label: 'Status', options: Object.entries(outcomes).map(([value, status]) => [value, status.label]) },
];
const timestamp = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Berlin',
});
type Event = {
  id: number;
  occurred_at: string;
  source: keyof typeof sources;
  action: keyof typeof actionLabels;
  has_exchange: boolean;
  outcome: keyof typeof outcomes;
  proposal_id: string | null;
  record_id: number | null;
  details?: { before: { name: string } | null; after: { name: string } | null };
};
type Page = { items: Event[]; next: number | null };

export function AuditLog({ version, range, preview = false, demoEvents = [] }: {
  version: number; range: DateRange | null; preview?: boolean; demoEvents?: Event[];
}) {
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [cursors, setCursors] = useState<(number | null)[]>([null]);
  const [page, setPage] = useState<Page>();
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const cursor = cursors.at(-1);
  useEffect(() => { setCursors([null]); }, [range]);

  useEffect(() => {
    const controller = new AbortController();
    if (preview) {
      const selected = demoEvents.filter((item) =>
        (!range || (item.occurred_at.slice(0, 10) >= range.start && item.occurred_at.slice(0, 10) <= range.end))
        && Object.entries(filters).every(([field, value]) => value === 'all' || item[field as keyof Event] === value)
        && (!cursor || item.id < cursor));
      const items = selected.slice(0, 8);
      setPage({ items, next: selected.length > items.length ? items.at(-1)?.id ?? null : null });
      setError(false);
      return () => controller.abort();
    }
    const params = new URLSearchParams();
    if (range) { params.set('start', range.start); params.set('end', range.end); }
    if (cursor) params.set('before', String(cursor));
    for (const [field, value] of Object.entries(filters)) if (value !== 'all') params.set(field, value);
    setPage(undefined);
    setError(false);
    fetch('/api/logs?' + params, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error();
        return response.json() as Promise<Page>;
      })
      .then((data) => { if (!controller.signal.aborted) setPage(data); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [cursor, filters, refresh, version, range, preview]);

  const dateOnly = new Intl.DateTimeFormat('en-US', { dateStyle: 'short', timeZone: 'Europe/Berlin' });
  const eventDate = (item: Event) => dateOnly.format(new Date(item.occurred_at));
  return (
    <Card className="audit-card" radius="md" padding="none">
      <div className="audit-toolbar">
        <div className="audit-title"><ListFilter aria-hidden="true" /><h2>Recorded events</h2></div>
        <div className="audit-filters">
          {controls.map(({ field, label, options }) => (
            <label key={field}>
              <span>{label}</span>
              <CustomSelect size="sm" aria-label={label} value={filters[field] || 'all'}
                options={[{ value: 'all', label: 'All' }, ...options.map(([value, name]) => ({ value, label: name }))]}
                onValueChange={(value) => {
                  setCursors([null]);
                  setFilters({ ...filters, [field]: value });
                }} />
            </label>
          ))}
          <IconButton variant="outline" aria-label="Refresh activity log" title="Refresh activity log"
            onClick={() => { setCursors([null]); setRefresh(refresh + 1); }}><RotateCw aria-hidden="true" /></IconButton>
        </div>
      </div>
      <Table aria-busy={!page && !error} density="default" stickyHeader={false} className="audit-table">
        <caption className="sr-only">Audit events, newest to oldest</caption>
        <TableHeader><TableRow>
          {['Event', 'Source', 'Date and time', 'Status', 'Reference', 'Interaction'].map((title) =>
            <TableHead key={title} scope="col">{title}</TableHead>)}
        </TableRow></TableHeader>
        <TableBody>
          {page?.items.map((item, index) => {
            const EventIcon = item.action === 'account' ? Wallet : item.action === 'chat' ? Bot : ReceiptText;
            const SourceIcon = { manual: UserRound, assistant: Bot, system: Settings2 }[item.source];
            const status = outcomes[item.outcome];
            return <Fragment key={item.id}>
              {(index === 0 || eventDate(page.items[index - 1]) !== eventDate(item)) &&
                <TableRow><TableCell colSpan={6}><span className="list-date">{eventDate(item)}</span></TableCell></TableRow>}
              <TableRow>
              <TableCell><span className="audit-event"><span className="audit-event-icon"><EventIcon aria-hidden="true" /></span>
                <span><strong>{actionLabels[item.action]}</strong><small>Event #{item.id}</small></span></span></TableCell>
              <TableCell><span className="audit-source"><SourceIcon aria-hidden="true" />{sources[item.source]}</span></TableCell>
              <TableCell><time dateTime={item.occurred_at}>{timestamp.format(new Date(item.occurred_at))}</time></TableCell>
              <TableCell><Badge variant={status.variant} className={`audit-status-${item.outcome}`}>{status.label}</Badge></TableCell>
              <TableCell>{item.record_id && <span>Record #{item.record_id}</span>}
                {item.action === 'category' && item.details && (
                  <small>{[item.details.before?.name, item.details.after?.name]
                    .filter((name, index, names) => name && name !== names[index - 1]).join(' → ')}</small>
                )}
                {item.proposal_id && <small title={item.proposal_id}>Proposal {item.proposal_id.slice(0, 8)}</small>}
                {!item.record_id && !item.proposal_id && '—'}</TableCell>
              <TableCell>{item.has_exchange ? <AuditExchange eventId={item.id} /> :
                 <small>{item.source === 'assistant' ? 'Not recorded' : '—'}</small>}</TableCell>
            </TableRow></Fragment>;
          })}
          {!page?.items.length && <TableRow><TableCell colSpan={6} className="audit-empty">
            {!page && !error ? <SkeletonRows count={5} /> : <span role={error ? 'alert' : 'status'}>
               {error ? 'Could not load activity log.' : 'No events match these filters.'}
            </span>}
          </TableCell></TableRow>}
        </TableBody>
      </Table>
      <div className="audit-pagination">
        <span>Page {cursors.length}{page ? ` · ${page.items.length} events` : ''}</span>
        <div>
          <Button variant="outline" size="sm" disabled={!page || cursors.length === 1}
            onClick={() => setCursors(cursors.slice(0, -1))}><ChevronLeft aria-hidden="true" />Previous</Button>
          <Button variant="outline" size="sm" disabled={!page?.next}
            onClick={() => { if (page?.next) setCursors([...cursors, page.next]); }}>Next<ChevronRight aria-hidden="true" /></Button>
        </div>
      </div>
    </Card>
  );
}
