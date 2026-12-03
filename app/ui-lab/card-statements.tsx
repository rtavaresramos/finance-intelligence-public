import type { ReactNode } from 'react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from './vendor/components/ui/accordion';
import { Badge } from './vendor/components/ui/badge';
import { Button } from './vendor/components/ui/button';

type Charge = { description: string; cents: number; category?: string; installment?: number; installment_count?: number };
type Occurrence = { description: string; date: string; cents: number | null };
type Payment = { occurred_on: string; cents: number };
export type Statement = {
  card_id: number;
  cycle: string;
  due_on: string;
  closes_on: string;
  balance: number;
  paid: number;
  adjustment: number;
  official_cents: number | null;
  charges: Charge[];
  occurrences: Occurrence[];
  payments: Payment[];
};

export const dateLabel = (value: string) => value.split('-').reverse().join('/');
export const money = (cents: number, currency: string) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(cents / 100);

export function CardAction({ children, id, action, primary = false }: {
  children: ReactNode;
  id: string | number;
  action: string;
  primary?: boolean;
}) {
  return <Button size="sm" variant={primary ? 'default' : 'outline'} data-card-action={action} data-id={id}>
    {children}
  </Button>;
}

function statementStatus(bill: Statement, today: string) {
  if (bill.balance === 0 && bill.paid > 0) return { label: 'Paid', variant: 'accent' } as const;
  if (bill.balance < 0) return { label: 'Credit balance', variant: 'accent' } as const;
  if (bill.due_on < today && bill.balance > 0) return { label: 'Overdue balance', variant: 'destructive' } as const;
  if (bill.official_cents == null) return { label: 'Estimated', variant: 'outline' } as const;
  return { label: 'Confirmed', variant: 'secondary' } as const;
}

export function CardStatements({ statements, currency, today, readOnly = false }: {
  statements: { bill: Statement; index: number }[];
  currency: string;
  today: string;
  readOnly?: boolean;
}) {
  return <Accordion type="multiple" variant="flush" className="card-statement-list">
    {statements.map(({ bill, index }) => {
      const status = statementStatus(bill, today);
      return <AccordionItem key={bill.cycle} value={bill.cycle}>
        <AccordionTrigger className="card-statement-trigger">
          <span className="card-statement-summary">
            <span className="card-statement-date">
              <span className="sr-only">Due date </span>
              <time dateTime={bill.due_on}>{dateLabel(bill.due_on)}</time>
            </span>
            <span className="card-statement-balance">
              <span className="sr-only">Balance </span>{money(bill.balance, currency)}
            </span>
            <span className="card-statement-status"><Badge variant={status.variant}>{status.label}</Badge></span>
          </span>
        </AccordionTrigger>
        <AccordionContent className="card-statement-details">
          <dl className="card-metrics">
            <div><dt>Closing date</dt><dd><time dateTime={bill.closes_on}>{dateLabel(bill.closes_on)}</time></dd></div>
            <div><dt>Paid</dt><dd>{money(bill.paid, currency)}</dd></div>
            {bill.adjustment !== 0 && <div><dt>Official total adjustment</dt><dd>{money(bill.adjustment, currency)}</dd></div>}
          </dl>
          {bill.charges.map((charge, item) => <div className="budget-heading budget-row" key={item}>
            <span>{charge.description}
              {charge.installment ? ` · Installment ${charge.installment}/${charge.installment_count}` : ''}
              {' · '}{money(charge.cents, currency)}</span>
            {!readOnly && charge.category && <CardAction id={`${index}:${item}`} action="move">Move to statement</CardAction>}
          </div>)}
          {bill.occurrences.map((occurrence, item) => <div className="budget-heading budget-row" key={item}>
            <span>{occurrence.description} · {dateLabel(occurrence.date)} · {occurrence.cents == null ? 'Amount pending' : money(occurrence.cents, currency)} · Expected</span>
            {!readOnly && <CardAction id={`${index}:${item}`} action="occurrence">Reconcile charge</CardAction>}
          </div>)}
          {bill.payments.map((payment, item) => <div className="budget-heading budget-row" key={item}>
            <span>{dateLabel(payment.occurred_on)} · {money(payment.cents, currency)}</span>
            {!readOnly && <CardAction id={`${index}:${item}`} action="unlink">Unlink</CardAction>}
          </div>)}
          {!readOnly && <div className="form-actions">
            <CardAction id={index} action="confirm">Confirm statement</CardAction>
            <CardAction id={index} action="adjust">Register adjustment</CardAction>
            <CardAction id={index} action="pay">Register payment</CardAction>
            <CardAction id={index} action="link">Link debit</CardAction>
            {bill.official_cents == null && <CardAction id={index} action="migrate">Import standalone statement</CardAction>}
          </div>}
        </AccordionContent>
      </AccordionItem>;
    })}
  </Accordion>;
}
