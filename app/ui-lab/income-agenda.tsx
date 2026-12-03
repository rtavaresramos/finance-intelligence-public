import { SkeletonRows } from './loading-skeleton';
import { format } from 'date-fns';
import { CalendarClock, CalendarDays, CircleCheck, List, Pencil, Trash2 } from 'lucide-react';
import { Fragment, useState } from 'react';
import type { Account } from './editor';
import { IncomeForm, incomeFrequencies, type IncomeSelection, type Series } from './income-form';
import { PaginatedList } from './pagination';
import type { DateRange } from './period-filter';
import { RecordDialog } from './record-dialog';
import { Badge } from './vendor/components/ui/badge';
import { Button } from './vendor/components/ui/button';
import { CalendarGrid, type CalendarLegendItem } from './vendor/components/ui/calendar-grid';
import { Card } from './vendor/components/ui/card';
import { IconButton } from './vendor/components/ui/icon-button';
import { SegmentedControl, SegmentedControlContent, SegmentedControlList, SegmentedControlTrigger } from './vendor/components/ui/segmented-control';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './vendor/components/ui/table';
import { TooltipProvider } from './vendor/components/ui/tooltip';
import { formatCents, formatDateBR } from './wizard-helpers';

export { IncomeForm, type Series };
export type AgendaItem = Series | (Pick<Series, 'name' | 'next_on' | 'expected_cents' | 'account_name' | 'currency'>
  & { id: string; cardBill: true; direction: 'expense'; card_id: number; cycle: string });
const isCardBill = (row: AgendaItem): row is Exclude<AgendaItem, Series> => 'cardBill' in row;
const agendaLegend: CalendarLegendItem[] = [
  { status: 'income', label: 'Recebimentos', dotStatus: 'accent' },
  { status: 'expense', label: 'Expenses', dotStatus: 'busy' },
];
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());

export type PayAgendaCard = (row: Exclude<AgendaItem, Series>, trigger: HTMLElement) => void;

export function AgendaPreview({ rows, preview, failed, accounts, onSaved, onPayCard }: {
  rows?: AgendaItem[]; preview: boolean; failed: boolean; accounts: Account[]; onSaved: () => void; onPayCard: PayAgendaCard;
}) {
  const [receipt, setReceipt] = useState<{ series: Series; trigger: HTMLElement }>();
  const [selectedDay, setSelectedDay] = useState<string>();
  const currentDay = today();
  const upcoming = rows?.filter((row) => row.next_on >= currentDay) ?? [];
  const visible = selectedDay
    ? rows?.filter((row) => row.next_on === selectedDay) ?? []
    : upcoming.slice(0, 4);

  return <>
    <div className="panel-header">
      <h2 id="agenda-preview-title">Financial calendar</h2>
      <a href="#compromissos">Open calendar ↗</a>
    </div>
    {failed ?
      <p role="alert">Não foi possível carregar a agenda.</p> : !rows ?
      <SkeletonRows count={3} /> : <>
        <TooltipProvider>
          <CalendarGrid
            compact
            currentDate={new Date(`${currentDay}T12:00:00`)}
            selectedDate={selectedDay}
            events={rows.map((row) => ({
              id: String(row.id), title: row.name, date: row.next_on, status: row.direction,
            }))}
            onSelectDate={(date) => setSelectedDay(format(date, 'yyyy-MM-dd'))}
            onSelectEvent={(event) => setSelectedDay(event.date)}
          />
        </TooltipProvider>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <h3 aria-live="polite">{selectedDay ? `Eventos de ${formatDateBR(selectedDay)}` : 'Próximos eventos'}</h3>
          {selectedDay && <Button type="button" variant="outline" size="sm" onClick={() => setSelectedDay(undefined)}>Ver próximos</Button>}
        </div>
        {visible.length ? <PaginatedList key={selectedDay} items={visible} label="Páginas de eventos">{(items) => <ul className="mt-2 divide-y divide-hairline">
          {items.map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
            <div className="min-w-0 break-words">
              <strong>{row.name}</strong>
              <div className="text-xs text-muted-foreground">
                <time dateTime={row.next_on}>{formatDateBR(row.next_on)}</time>
                {' · '}{row.direction === 'expense' ? 'Despesa' : 'Recebimento'}
              </div>
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <span className="agenda-preview-amount text-sm tabular-nums">
                {row.expected_cents == null ? 'Variável' : formatCents(row.expected_cents, row.currency)}
              </span>
              {!preview && <IconButton variant="outline" size="sm"
                aria-label={`Registrar ${row.direction === 'expense' ? 'pagamento' : 'recebimento'} de ${row.name}`}
                onClick={(event) => {
                  if (isCardBill(row)) onPayCard(row, event.currentTarget);
                  else setReceipt({ series: row, trigger: event.currentTarget });
                }}>
                <CircleCheck aria-hidden="true" />
              </IconButton>}
            </div>
          </li>)}
        </ul>}</PaginatedList> : <p className="mt-2 text-sm text-muted-foreground">
          {selectedDay ? 'Nenhuma previsão para este dia.' : 'Nenhum evento próximo na agenda.'}
        </p>}
      </>}
    {receipt && <IncomeForm selection={{ mode: 'receipt', series: receipt.series }} accounts={accounts}
      close={() => setReceipt(undefined)} restoreFocus={() => {
        if (receipt.trigger.isConnected) receipt.trigger.focus();
        else document.querySelector<HTMLAnchorElement>('#agenda-preview .panel-header a')?.focus();
      }} saved={() => { setReceipt(undefined); onSaved(); }} />}
  </>;
}

export function IncomeAgenda({ accounts, rows: allRows, preview, range, currency, failed, onSaved }: {
  accounts: Account[]; rows?: AgendaItem[]; preview: boolean; range: DateRange | null; currency: string; failed: boolean; onSaved: () => void;
}) {
  const rows = allRows?.filter((row) => (currency === 'all' || row.currency === currency)
    && (!range || (row.next_on >= range.start && row.next_on <= range.end)));
  const [selection, setSelection] = useState<IncomeSelection>();
  const [removing, setRemoving] = useState<Series>();
  const [calendarDay, setCalendarDay] = useState<string>();
  const currentDay = today();
  const initialDay = range && (currentDay < range.start || currentDay > range.end) ? range.start : currentDay;
  const selectedDay = calendarDay && (!range || (calendarDay >= range.start && calendarDay <= range.end)) ? calendarDay : initialDay;
  const dayRows = rows?.filter((row) => row.next_on === selectedDay);

  const renderTable = (tableRows: AgendaItem[], groupByDate: boolean) => <PaginatedList
    key={groupByDate ? `${currency}/${range?.start}/${range?.end}` : selectedDay}
    items={tableRows} label="Páginas da agenda">{(items) => <Table stickyHeader={false} containerClassName="overflow-x-auto">
      <TableHeader><TableRow>{['Previsão', 'Conta', 'Previsto', 'Data', 'Status', 'Ações'].map((label) =>
        <TableHead scope="col" key={label}>{label}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{items.map((row, index) => <Fragment key={row.id}>
        {groupByDate && items[index - 1]?.next_on !== row.next_on && <TableRow><TableCell colSpan={6}>
          <time className="list-date" dateTime={row.next_on}>{formatDateBR(row.next_on)}</time>
        </TableCell></TableRow>}
        <TableRow>
          <TableCell><strong>{row.name}</strong><br />{isCardBill(row) ? 'Fatura de cartão' : (row.direction === 'expense' ? 'Despesa · ' : '') + incomeFrequencies[row.frequency as keyof typeof incomeFrequencies]}</TableCell>
          <TableCell>{row.account_name} · {row.currency}</TableCell>
          <TableCell>{row.expected_cents == null ? 'Variável' : formatCents(row.expected_cents, row.currency)}</TableCell>
          <TableCell>{formatDateBR(row.next_on)}</TableCell>
          <TableCell><Badge variant={row.next_on < currentDay ? 'destructive' : 'secondary'}>
             {row.next_on < currentDay ? (isCardBill(row) ? 'Overdue balance' : 'Overdue') : 'Expected'}
          </Badge></TableCell>
          <TableCell>{isCardBill(row) ? <a href="#cartoes">View cards ↗</a> : preview ? 'Demo fixture' : <div className="audit-source">
            <IconButton aria-label="Editar" title="Editar" variant="ghost" size="sm" onClick={() => setSelection({ mode: 'edit', series: row })}><Pencil aria-hidden="true" /></IconButton>
            <IconButton aria-label="Ajustar" title="Ajustar" data-action-tone="warning" variant="outline" size="sm" onClick={() => setSelection({ mode: 'update', series: row })}><CalendarClock aria-hidden="true" /></IconButton>
            <IconButton aria-label={row.direction === 'expense' ? 'Pagar' : 'Receber'} title={row.direction === 'expense' ? 'Pagar' : 'Receber'} variant="outline" size="sm" onClick={() => setSelection({ mode: 'receipt', series: row })}><CircleCheck aria-hidden="true" /></IconButton>
            <IconButton aria-label="Excluir" title="Excluir" data-action-tone="danger" variant="ghost" size="sm" onClick={() => setRemoving(row)}><Trash2 aria-hidden="true" /></IconButton>
          </div>}</TableCell>
        </TableRow>
      </Fragment>)}</TableBody>
    </Table>}</PaginatedList>;

  const status = failed ? <p role="alert">Não foi possível carregar a agenda.</p> :
    !rows ? <SkeletonRows count={3} /> : null;

  return <Card padding="md">
    <div className="panel-header"><h2>Recebimentos, despesas recorrentes e faturas</h2></div>
    <SegmentedControl defaultValue="list" className="space-y-4">
      <SegmentedControlList aria-label="Visualização da agenda">
        <SegmentedControlTrigger value="list"><List size={16} aria-hidden="true" />Lista</SegmentedControlTrigger>
        <SegmentedControlTrigger value="calendar"><CalendarDays size={16} aria-hidden="true" />Calendário</SegmentedControlTrigger>
      </SegmentedControlList>
      <SegmentedControlContent value="list">
        {status ?? (rows?.length ? renderTable(rows, true) : <p>Nenhuma previsão para estes filtros.</p>)}
      </SegmentedControlContent>
      <SegmentedControlContent value="calendar" className="space-y-4">
        {status ?? <>
          <TooltipProvider>
            <CalendarGrid
              key={`${range?.start ?? ''}/${range?.end ?? ''}`}
              legendItems={agendaLegend}
              initialDate={new Date(`${selectedDay}T12:00:00`)}
              currentDate={new Date(`${currentDay}T12:00:00`)}
              selectedDate={selectedDay}
              isDateDisabled={range ? (date) => {
                const day = format(date, 'yyyy-MM-dd');
                return day < range.start || day > range.end;
              } : undefined}
              events={rows?.map((row) => ({
                id: String(row.id), title: row.name, date: row.next_on,
                status: row.direction,
                 channel: row.next_on < currentDay ? 'Overdue' : 'Expected',
              }))}
              onSelectDate={(date) => setCalendarDay(format(date, 'yyyy-MM-dd'))}
              onSelectEvent={(event) => setCalendarDay(event.date)}
            />
          </TooltipProvider>
          <h3 aria-live="polite">Previsões de <time dateTime={selectedDay}>{formatDateBR(selectedDay)}</time></h3>
          {dayRows?.length ? renderTable(dayRows, false) : <p>Nenhuma previsão para este dia.</p>}
        </>}
      </SegmentedControlContent>
    </SegmentedControl>
    {removing && !preview && <RecordDialog title="Excluir da agenda?"
      description={`${removing.name} sairá da agenda. Os lançamentos já registrados serão mantidos.`}
      close={() => setRemoving(undefined)}
      save={async () => {
        const response = await fetch(`/api/recurring-income/${removing.id}`, { method: 'DELETE' });
        if (!response.ok) throw new Error((await response.json()).error || 'Não foi possível excluir.');
        onSaved();
      }} />}
    {selection && !preview && <IncomeForm selection={selection} accounts={accounts}
      close={() => setSelection(undefined)} saved={() => { setSelection(undefined); onSaved(); }} />}
  </Card>;
}
