import { toast } from 'sonner';
import { useState, type FormEvent } from 'react';
import { saveCredit, type Installment, type Plan } from './credit-editor';
import { DatePicker } from './vendor/components/ui/date-picker';
import { Input } from './vendor/components/ui/input';
import { MultiStepModal, MultiStepSummary } from './vendor/components/ui/multi-step-modal';
import { formatCents, formatDateBR } from './wizard-helpers';

export function CreditPayment({ plan, installment, today, onClose, onSaved }: {
  plan: Pick<Plan, 'id' | 'name' | 'currency'>; installment: Installment; today: string; onClose: () => void; onSaved: () => void;
}) {
  const [step, setStep] = useState(1);
  const [date, setDate] = useState(today);
  const [movementId, setMovementId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dirty = date !== today || movementId.trim() !== '';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (step === 1) {
       if (!date) { setError('Enter the payment date.'); return; }
       if (movementId.trim() && !/^\d+$/.test(movementId.trim())) { setError('Enter numbers only for the transaction ID.'); return; }
      setStep(2);
      return;
    }
    setBusy(true);
    try {
      const id = movementId.trim();
      await saveCredit('/payment', { plan_id: plan.id, number: installment.number, date, movement_id: id ? Number(id) : null });
      onSaved();
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : 'Could not register the payment.';
      setError(message);
      toast.error(message);
    } finally { setBusy(false); }
  }

  return (
    <MultiStepModal
      open
      onOpenChange={(open) => { if (!open && !busy) onClose(); }}
      title={step === 1 ? 'Register installment payment' : 'Confirm payment'}
      description={step === 1
        ? `${plan.name} · installment ${installment.number} · ${formatCents(installment.cents, plan.currency)}.`
        : 'Review the details before recording the installment payment.'}
      step={step}
      totalSteps={2}
      stepKey={`credit-pay-${step}`}
      onBack={step === 2 ? () => { setError(''); setStep(1); } : undefined}
      primaryLabel={step === 1 ? 'Continue' : busy ? 'Registering…' : 'Confirm payment'}
      primaryType="submit"
      busy={busy}
      dirty={dirty}
      error={error}
      onFormSubmit={submit}
    >
      {step === 1 ? (
        <>
          <div className="editor-field">
            <label htmlFor="credit-pay-date">Payment date</label>
            <DatePicker id="credit-pay-date" value={date} onChange={(_, value) => setDate(value)} clearable={false} presets={[]} />
          </div>
          <div className="editor-field">
            <label htmlFor="credit-pay-movement">Existing transaction (optional)</label>
            <Input id="credit-pay-movement" inputMode="numeric" value={movementId} onChange={(event) => setMovementId(event.target.value)} placeholder="Transaction ID to link" />
          </div>
        </>
      ) : (
        <MultiStepSummary items={[
          { id: 'plan', label: 'Plan', value: `${plan.name} · installment ${installment.number}` },
          { id: 'value', label: 'Amount', value: formatCents(installment.cents, plan.currency) },
          { id: 'date', label: 'Payment date', value: formatDateBR(date), onEdit: () => setStep(1) },
          { id: 'link', label: 'Source', value: movementId.trim() ? `Link to transaction #${movementId.trim()}` : 'Create a new expense', onEdit: () => setStep(1) },
        ]} />
      )}
    </MultiStepModal>
  );
}
