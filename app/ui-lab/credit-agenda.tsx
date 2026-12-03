import { useState } from 'react';
import { CircleCheck, Pencil, Trash2 } from 'lucide-react';
import type { Account } from './editor';
import { CreditEditor, creditTypes, isInstallmentPaid, saveCredit, type CreditCardOption, type Installment, type Plan } from './credit-editor';
import { CreditPayment } from './credit-payment';
import { PaginatedList } from './pagination';
import { RecordDialog } from './record-dialog';
import { Badge } from './vendor/components/ui/badge';
import { Button } from './vendor/components/ui/button';
import { Card } from './vendor/components/ui/card';
import { IconButton } from './vendor/components/ui/icon-button';
import { ProgressBar } from './vendor/components/ui/progress-bar';
import { formatCents, formatDateBR } from './wizard-helpers';

export { CreditEditor, CreditPayment };
export type CreditProps = { accounts: Account[]; cards: CreditCardOption[]; plans: Plan[]; today: string; preview?: boolean; onSaved: () => void };

export function CreditAgenda({ accounts, cards, plans, today, preview = false, onSaved }: CreditProps) {
  const [editor, setEditor] = useState<{ plan?: Plan }>();
  const [cancelling, setCancelling] = useState<Plan>();
  const [payment, setPayment] = useState<{ plan: Plan; installment: Installment }>();
  return (
    <Card padding="md" className="credit-agenda">
      <div className="panel-header">
        <div><h2>Credit and installments</h2><p>Installment purchases, statements, and loans</p></div>
        {!preview && <Button variant="outline" size="sm" disabled={!accounts.length} onClick={() => setEditor({})}>New credit</Button>}
      </div>
      {!plans.length && <p className="empty">{accounts.length ? 'No credit plan registered.' : 'Add a paying account to register credit.'}</p>}
      <PaginatedList items={plans} label="Credit pages">{(items) => items.map((plan) => {
        const paid = plan.installments.filter(isInstallmentPaid);
        const pending = plan.installments.filter((row) => !isInstallmentPaid(row));
        const next = pending[0];
        const late = Boolean(next && next.due_on < today);
        const outstanding = pending.reduce((sum, row) => sum + row.cents, 0);
        return (
          <article className="credit-plan" key={plan.id}>
            <div className="budget-heading">
              <div><h3>{plan.name}</h3><p className="budget-caption">{creditTypes[plan.kind]} · {plan.provider.trim() || 'Source pending'} · {plan.account_name} · {plan.currency}</p></div>
              {!plan.cancelled_at && !preview && <div className="record-actions">
                <IconButton variant="ghost" size="sm" title="Edit" aria-label={`Edit ${plan.name}`} onClick={() => setEditor({ plan })}><Pencil /></IconButton>
                <IconButton variant="ghost" size="sm" title="Cancel outstanding balance" data-action-tone="warning" aria-label={`Cancel ${plan.name}`} onClick={() => setCancelling(plan)}><Trash2 /></IconButton>
              </div>}
            </div>
            <div className="budget-heading budget-caption">
              <span>{paid.length} of {plan.installments.length} installments paid</span>
              <Badge variant={late && !plan.cancelled_at ? 'destructive' : 'secondary'}>
                {plan.cancelled_at ? 'Canceled' : !next ? 'Paid off' : late ? 'Overdue' : 'Up to date'}
              </Badge>
            </div>
            <ProgressBar size="sm" value={100 * paid.length / plan.installments.length} aria-label={`Installments paid for ${plan.name}`} />
            {!plan.cancelled_at && next && <p className="budget-caption">
              Installment {next.number}/{plan.installments.length} · {late ? 'Was due on' : 'Due on'} {formatDateBR(next.due_on)}
              {' · '}{formatCents(next.cents, plan.currency)} · {formatCents(outstanding, plan.currency)} outstanding
            </p>}
            <details className="credit-installments">
              <summary>View installments</summary>
              <PaginatedList items={plan.visibleInstallments ?? plan.installments} label={`Installment pages for ${plan.name}`}>{(rows) => rows.map((row) => (
                <div className="budget-heading credit-installment" key={row.number}>
                  <span>Installment {row.number} · {formatDateBR(row.due_on)}</span>
                  <span>{formatCents(row.cents, plan.currency)} · {isInstallmentPaid(row) ? (row.paid_before_tracking ? 'Paid before registration' : 'Paid') : plan.cancelled_at ? 'Canceled' : row.due_on < today ? 'Overdue' : 'Expected'}</span>
                  {!preview && !plan.cancelled_at && !isInstallmentPaid(row) && <IconButton variant="outline" size="sm"
                    title="Register payment" aria-label={`Register payment for installment ${row.number}`}
                    onClick={() => setPayment({ plan, installment: row })}><CircleCheck /></IconButton>}
                </div>
              ))}</PaginatedList>
            </details>
          </article>
        );
      })}</PaginatedList>
      {editor && <CreditEditor accounts={accounts} cards={cards} today={today} plan={editor.plan}
        onClose={() => setEditor(undefined)} onSaved={() => { setEditor(undefined); onSaved(); }} />}
      {cancelling && <RecordDialog title="Cancel credit plan?" confirmLabel="Cancel credit" tone="warning"
        description={`Open installments for ${cancelling.name} will be removed from projections. Recorded payments will be kept.`}
        close={() => setCancelling(undefined)} save={async () => {
          await saveCredit('/cancel', { plan_id: cancelling.id }); onSaved();
        }} />}
      {payment && <CreditPayment {...payment} today={today} onClose={() => setPayment(undefined)}
        onSaved={() => { setPayment(undefined); onSaved(); }} />}
    </Card>
  );
}
