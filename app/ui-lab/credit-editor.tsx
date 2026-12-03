import { toast } from 'sonner';
import { useState, type FormEvent } from 'react';
import type { Account } from './editor';
import { categoryValue, useCategoryOptions } from './category-options';
import { Checkbox } from './vendor/components/ui/checkbox';
import { DatePicker } from './vendor/components/ui/date-picker';
import { Input } from './vendor/components/ui/input';
import { MultiStepModal, MultiStepSummary, type MultiStepSummaryItem } from './vendor/components/ui/multi-step-modal';
import { CustomSelect } from './vendor/components/ui/select';
import { formatCents, formatDateBR, formatMoneyInput, parseDecimal } from './wizard-helpers';

export const creditTypes = { installment: 'Installment purchase', card: 'Credit card', loan: 'Loan' };
const providerLabels: Record<string, string> = {
  installment: 'Card or merchant', card: 'Card used', loan: 'Loan provider',
};
export type Installment = { number: number; due_on: string; cents: number; movement_id: number | null; paid_before_tracking?: boolean };
export type CreditCardOption = { id: number; name: string; currency: string; account_name: string };
export type Plan = {
  id: number; name: string; kind: keyof typeof creditTypes; provider: string; card_id?: number | null; account_id: number;
  account_name: string; currency: string; category: string; category_id?: number | null; total_cents: number;
  cancelled_at: string | null; installments: Installment[]; visibleInstallments?: Installment[];
};
export const isInstallmentPaid = (row: Installment) => row.movement_id != null || Boolean(row.paid_before_tracking);

export async function saveCredit(action: string, body: object) {
  const response = await fetch('/api/credit' + action, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error((await response.json()).error || 'Could not save the credit plan.');
}

export function CreditEditor({ accounts, cards, today, plan, onSaved, onClose, onBackToPicker, restoreFocus }: {
  accounts: Account[]; cards: CreditCardOption[]; today: string; plan?: Plan; onSaved: () => void; onClose: () => void;
  onBackToPicker?: () => void; restoreFocus?: () => void;
}) {
  const editing = Boolean(plan);
  const fixedSchedule = Boolean(plan?.installments.some(isInstallmentPaid));
  const linkedPayments = Boolean(plan?.installments.some((row) => row.movement_id != null));
  const summaryStep = 4;

  const initName = plan?.name ?? '';
  const initKind = plan?.kind ?? 'installment';
  const initProvider = plan?.kind === 'card' ? '' : plan?.provider ?? '';
  const initCard = String(plan?.card_id ?? '');
  const initCategory = categoryValue(plan);
  const initAccount = String(plan?.account_id ?? accounts[0]?.id ?? '');
  const initAmount = plan ? (plan.total_cents / 100).toFixed(2) : '';
  const initCount = String(plan?.installments.length ?? 1);
  const initDue = plan?.installments[0]?.due_on ?? today;
  const initPaidCount = String(plan?.installments.filter((row) => row.paid_before_tracking).length ?? 0);

  const [step, setStep] = useState(editing ? summaryStep : 1);
  const [returnToSummary, setReturnToSummary] = useState(false);
  const [name, setName] = useState(initName);
  const [kind, setKind] = useState<string>(initKind);
  const [card, setCard] = useState(initCard);
  const [provider, setProvider] = useState(initProvider);
  const [category, setCategory] = useState(initCategory);
  const [account, setAccount] = useState(initAccount);
  const [amount, setAmount] = useState(initAmount);
  const [count, setCount] = useState(initCount);
  const [inProgress, setInProgress] = useState(false);
  const [paidCount, setPaidCount] = useState(initPaidCount);
  const [due, setDue] = useState(initDue);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const { options, message } = useCategoryOptions(true, 'expense', plan);
  const categoryName = options.find((option) => option.value === category)?.label;
  const selectedAccount = accounts.find((item) => String(item.id) === account);
  const selectedCard = cards.find((item) => String(item.id) === card);
  const originError = kind === 'card'
    ? (selectedCard ? null : 'Select the card used.')
    : (provider.trim() ? null : 'Enter the credit provider.');
  const currency = selectedAccount?.currency ?? 'EUR';
  const totalValue = parseDecimal(amount);
  const parcelCount = Number(count);
  const avgInstallment = totalValue && totalValue > 0 && parcelCount >= 1
    ? formatCents(Math.round((totalValue * 100) / parcelCount), currency)
    : null;

  const showPaidCount = plan ? !linkedPayments : inProgress;
  const dirty = name !== initName || kind !== initKind || provider !== initProvider || card !== initCard || category !== initCategory
    || account !== initAccount || amount !== initAmount || count !== initCount || due !== initDue
    || inProgress || paidCount !== initPaidCount;

  function jumpTo(target: number) {
    setError('');
    setReturnToSummary(true);
    setStep(target);
  }

  function validateStep(): string | null {
    if (step === 1) {
      if (!name.trim()) return 'Enter a description for the credit plan.';
      if (originError) return originError;
      if (!categoryName) return 'Select an expense category.';
    }
    if (step === 2) {
      if (!selectedAccount) return 'Select the paying account.';
      if (kind === 'card' && selectedCard?.currency !== currency) return 'Choose a paying account in the card currency.';
      if (totalValue === null || totalValue <= 0) return 'Enter a total amount greater than zero.';
      if (!Number.isInteger(parcelCount) || parcelCount < 1 || parcelCount > 360) return 'Enter between 1 and 360 installments.';
    }
    if (step === 3) {
      if (showPaidCount) {
        const paid = Number(paidCount);
        if (!Number.isInteger(paid) || paid < 0 || paid >= parcelCount) return `Paid installments must be between 0 and ${Math.max(0, parcelCount - 1)}.`;
      }
      if (!due) return 'Select the first due date.';
    }
    return null;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (step < summaryStep) {
      const validation = validateStep();
      if (validation) { setError(validation); return; }
      if (returnToSummary) { setReturnToSummary(false); setStep(summaryStep); }
      else setStep((current) => current + 1);
      return;
    }
    if (originError) {
      jumpTo(1);
      setError(originError);
      return;
    }
    setBusy(true);
    try {
      await saveCredit(plan ? '/update' : '', {
        name: name.trim(),
        kind,
        provider: kind === 'card' ? null : provider.trim(),
        card_id: kind === 'card' ? Number(card) : null,
        ...(category === 'legacy' ? {} : { category_id: Number(category) }),
        account_id: Number(account),
        amount: amount.trim(),
        first_due: due,
        count: parcelCount,
        ...(showPaidCount ? { paid_count: Number(paidCount) } : {}),
        plan_id: plan?.id,
      });
      onSaved();
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : 'Could not save.';
      setError(message);
      toast.error(message);
    } finally { setBusy(false); }
  }

  const headers: Record<number, [string, string]> = {
    1: [editing ? 'Edit details' : 'New credit plan', 'Enter the type, provider, and expense category.'],
    2: ['Amount and installments', 'Enter the total amount, including known interest.'],
    3: ['Schedule', 'Enter the first due date and any installments already paid.'],
    4: [editing ? 'Edit credit plan' : 'Credit plan summary', editing ? 'Select an editable row to adjust it before saving.' : 'Review the installment plan details before saving.'],
  };
  const [title, description] = headers[step];

  const summaryItems: MultiStepSummaryItem[] = [
    { id: 'kind', label: 'Type', value: creditTypes[kind as keyof typeof creditTypes] ?? kind, onEdit: () => jumpTo(1) },
    { id: 'name', label: 'Description', value: name.trim() || '—', onEdit: () => jumpTo(1) },
    { id: 'provider', label: providerLabels[kind], value: (kind === 'card' ? selectedCard?.name ?? (plan?.kind === 'card' ? plan.provider : '') : provider.trim()) || 'Provider pending', onEdit: () => jumpTo(1) },
    { id: 'category', label: 'Category', value: categoryName ?? '—', onEdit: () => jumpTo(1) },
    {
      id: 'account', label: 'Paying account',
      value: selectedAccount ? `${selectedAccount.name} · ${selectedAccount.currency}` : '—',
      onEdit: fixedSchedule ? undefined : () => jumpTo(2),
    },
    {
      id: 'amount', label: 'Total to pay',
      value: formatMoneyInput(amount, currency),
      onEdit: fixedSchedule ? undefined : () => jumpTo(2),
    },
    {
      id: 'count', label: 'Installments',
      value: avgInstallment ? `${parcelCount}x (≈ ${avgInstallment})` : `${parcelCount}x`,
      onEdit: fixedSchedule ? undefined : () => jumpTo(2),
    },
    ...(showPaidCount ? [{ id: 'paid', label: 'Already paid', value: `${paidCount} of ${parcelCount}`, onEdit: () => jumpTo(3) }] : []),
    {
      id: 'due', label: inProgress ? '1º vencimento do contrato' : '1º vencimento',
      value: formatDateBR(due),
      onEdit: linkedPayments ? undefined : () => jumpTo(3),
    },
  ];

  const handleBack = step === 1
    ? onBackToPicker
    : (editing && step === summaryStep)
      ? undefined
      : () => {
          setError('');
          if (returnToSummary) { setReturnToSummary(false); setStep(summaryStep); }
          else setStep((current) => Math.max(1, current - 1));
        };

  return (
    <MultiStepModal
      open
      onOpenChange={(open) => { if (!open && !busy) onClose(); }}
      title={title}
      description={description}
      step={step}
      totalSteps={summaryStep}
      stepKey={`credit-${step}`}
      onBack={handleBack}
    primaryLabel={step < summaryStep ? (returnToSummary ? 'Apply' : 'Continue') : busy ? 'Saving…' : editing ? 'Save changes' : 'Save credit plan'}
      primaryType="submit"
      busy={busy}
      dirty={dirty}
      error={error}
      onFormSubmit={submit}
      onCloseAutoFocus={restoreFocus && ((event) => { event.preventDefault(); restoreFocus(); })}
    >
      {step === 1 && (
        <>
          <div className="editor-field">
            <label htmlFor="credit-kind">Type</label>
            <CustomSelect id="credit-kind" value={kind} onValueChange={setKind}
              options={Object.entries(creditTypes).map(([value, label]) => ({ value, label }))} />
          </div>
          <div className="editor-field">
            <label htmlFor="credit-name">Description</label>
            <Input id="credit-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder="E.g.: Laptop, Sofa" />
          </div>
          <div className="editor-field">
            <label htmlFor="credit-provider">{providerLabels[kind]} (required)</label>
            {kind === 'card' ? (
              <>
                <CustomSelect id="credit-provider" value={card} onValueChange={setCard}
                  placeholder="Select a card" disabled={!cards.length}
                  options={cards.map((item) => ({
                    value: String(item.id), label: `${item.name} · ${item.account_name} · ${item.currency}`,
                  }))} />
                {!cards.length && <small role="status">Register a card in Credit cards to continue.</small>}
              </>
            ) : <Input id="credit-provider" aria-required="true" value={provider} onChange={(event) => setProvider(event.target.value)} maxLength={80} />}
          </div>
          <div className="editor-field">
            <label htmlFor="credit-category">Expense category</label>
            <CustomSelect id="credit-category" value={category} options={options} onValueChange={setCategory} disabled={!options.length} />
            {!options.length && <small role="status">{message}</small>}
          </div>
        </>
      )}
      {step === 2 && (
        <>
          <div className="editor-field">
            <label htmlFor="credit-account">Paying account</label>
            <CustomSelect id="credit-account" value={account} onValueChange={setAccount} disabled={fixedSchedule}
              options={accounts.map((item) => ({ value: String(item.id), label: `${item.name} · ${item.currency}` }))} />
          </div>
          <div className="editor-field">
            <label htmlFor="credit-amount">Total to pay ({currency})</label>
            <Input id="credit-amount" inputMode="decimal" readOnly={fixedSchedule} placeholder="0,00"
              value={amount} onChange={(event) => setAmount(event.target.value)} />
          </div>
          <div className="editor-field">
            <label htmlFor="credit-count">Number of installments</label>
            <Input id="credit-count" type="number" min={1} max={360} readOnly={fixedSchedule}
              value={count} onChange={(event) => setCount(event.target.value)} />
          </div>
          {avgInstallment && <p className="budget-caption">Average installment: <strong>{avgInstallment}</strong></p>}
        </>
      )}
      {step === 3 && (
        <>
          {!plan && (
            <label className="transfer-toggle" htmlFor="credit-in-progress">
              <Checkbox id="credit-in-progress" checked={inProgress} onCheckedChange={(checked) => setInProgress(checked === true)} />
              Credit in progress
            </label>
          )}
          {showPaidCount && (
            <div className="editor-field">
              <label htmlFor="credit-paid-count">{plan ? 'Paid before registration' : 'Installments already paid'}</label>
              <Input id="credit-paid-count" type="number" min={0} max={Math.max(0, parcelCount - 1)}
                value={paidCount} onChange={(event) => setPaidCount(event.target.value)} />
              <p className="budget-caption">Count toward progress without creating account entries.</p>
            </div>
          )}
          <div className="editor-field">
            <label htmlFor="credit-due">{inProgress ? 'First contract due date' : 'First due date'}</label>
            <DatePicker id="credit-due" value={due} onChange={(_, value) => setDue(value)} clearable={false} presets={[]} />
          </div>
        </>
      )}
      {step === 4 && <MultiStepSummary items={summaryItems} />}
    </MultiStepModal>
  );
}
