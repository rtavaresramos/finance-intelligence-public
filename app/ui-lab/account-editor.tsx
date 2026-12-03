import { toast } from 'sonner';
import { useState, type FormEvent } from 'react';

import { Checkbox } from './vendor/components/ui/checkbox';
import { Input } from './vendor/components/ui/input';
import { MultiStepModal, MultiStepSummary, type MultiStepSummaryItem } from './vendor/components/ui/multi-step-modal';
import { CustomSelect } from './vendor/components/ui/select';
import { formatMoneyInput, parseDecimal } from './wizard-helpers';

export function AccountEditor({
  currency: initialCurrency, currencies, initial, onBackToPicker, restoreFocus, save,
}: {
  currency: string;
  currencies: string[];
  initial?: { name?: string; opening_cents?: number; is_reserve?: boolean };
  onBackToPicker?: () => void;
  restoreFocus: () => void;
  save: (payload: Record<string, FormDataEntryValue | boolean>) => Promise<void>;
}) {
  const editing = Boolean(initial);
  const summaryStep = 3;
  const initName = initial?.name ?? '';
  const initOpening = ((initial?.opening_cents ?? 0) / 100).toFixed(2);
  const initReserve = initial?.is_reserve ?? false;

  const [open, setOpen] = useState(true);
  const [step, setStep] = useState(editing ? summaryStep : 1);
  const [returnToSummary, setReturnToSummary] = useState(false);
  const [name, setName] = useState(initName);
  const [currency, setCurrency] = useState(initialCurrency);
  const [opening, setOpening] = useState(initOpening);
  const [reserve, setReserve] = useState(initReserve);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const dirty = name !== initName || currency !== initialCurrency || opening !== initOpening || reserve !== initReserve;

  function jumpTo(target: number) {
    setError('');
    setReturnToSummary(true);
    setStep(target);
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError('');
    if (step < summaryStep) {
      if (step === 1 && !name.trim()) { setError('Informe um nome ou apelido para a conta.'); return; }
      if (step === 2 && parseDecimal(opening) === null) { setError('Informe um saldo inicial válido.'); return; }
      if (returnToSummary) { setReturnToSummary(false); setStep(summaryStep); }
      else setStep((current) => current + 1);
      return;
    }
    setSaving(true);
    try {
      await save({ name: name.trim(), currency, opening: opening.trim(), is_reserve: reserve });
      setOpen(false);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : 'Não foi possível salvar.';
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  const headers: Record<number, [string, string]> = {
    1: [editing ? 'Editar identificação' : 'Nova conta', 'Escolha um apelido e a moeda da conta.'],
    2: ['Saldo e perfil', 'Defina o saldo inicial e se esta conta compõe suas reservas.'],
    3: [editing ? 'Editar conta' : 'Resumo da conta', editing ? 'Clique em uma linha para alterar antes de salvar.' : 'Confira os dados antes de cadastrar a conta.'],
  };
  const [title, description] = headers[step];

  const summaryItems: MultiStepSummaryItem[] = [
    { id: 'name', label: 'Nome', value: name.trim() || '—', onEdit: () => jumpTo(1) },
    { id: 'currency', label: 'Moeda', value: currency, onEdit: () => jumpTo(1) },
    { id: 'opening', label: 'Saldo inicial', value: formatMoneyInput(opening, currency), onEdit: () => jumpTo(2) },
    { id: 'reserve', label: 'Conta de reserva', value: reserve ? 'Sim' : 'Não', onEdit: () => jumpTo(2) },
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
      open={open}
      onOpenChange={(next) => { if (!saving) setOpen(next); }}
      title={title}
      description={description}
      step={step}
      totalSteps={summaryStep}
      stepKey={`account-${step}`}
      onBack={handleBack}
      primaryLabel={step < summaryStep ? (returnToSummary ? 'Aplicar' : 'Continuar') : saving ? 'Salvando…' : editing ? 'Salvar alterações' : 'Salvar conta'}
      primaryType="submit"
      busy={saving}
      dirty={dirty}
      error={error}
      onFormSubmit={submitForm}
      onCloseAutoFocus={(event) => { event.preventDefault(); restoreFocus(); }}
    >
      {step === 1 && (
        <>
          <div className="editor-field">
            <label htmlFor="account-name">Nome ou apelido</label>
            <Input id="account-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder="Ex.: Nubank, Sparkasse" />
          </div>
          <div className="editor-field">
            <label htmlFor="account-currency">Moeda</label>
            <CustomSelect id="account-currency" value={currency} onValueChange={setCurrency}
              options={currencies.map((value) => ({ value, label: value }))} />
          </div>
        </>
      )}
      {step === 2 && (
        <>
          <div className="editor-field">
            <label htmlFor="account-opening">Saldo inicial ({currency})</label>
            <Input id="account-opening" inputMode="decimal" value={opening} onChange={(event) => setOpening(event.target.value)} />
          </div>
          <label className="transfer-toggle" htmlFor="account-reserve">
            <Checkbox id="account-reserve" checked={reserve} onCheckedChange={(checked) => setReserve(checked === true)} />
            Conta de reserva
          </label>
        </>
      )}
      {step === 3 && <MultiStepSummary items={summaryItems} />}
    </MultiStepModal>
  );
}
