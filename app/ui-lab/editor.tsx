import { toast } from 'sonner';
import { useState, type FormEvent } from 'react';

import { AccountEditor } from './account-editor';
import type { Category } from './category-catalog';
import { categoryOptions, categoryValue } from './category-options';
import { Checkbox } from './vendor/components/ui/checkbox';
import { DatePicker } from './vendor/components/ui/date-picker';
import { Input } from './vendor/components/ui/input';
import { MultiStepModal, MultiStepSummary, type MultiStepSummaryItem } from './vendor/components/ui/multi-step-modal';
import { CustomSelect } from './vendor/components/ui/select';
import { formatDateBR, formatMoneyInput, parseDecimal } from './wizard-helpers';

export type Account = { id: number; name: string; currency: string };
export type Draft = {
  type: 'account' | 'movement';
  currency: string;
  currencies: string[];
  accounts: Account[];
  categories: Category[];
  cards?: (Account & { dueFor: (date: string) => string })[];
  date: string;
  initial?: {
    kind?: string; description?: string; category?: string; category_id?: number | null; account_id?: number;
    target_id?: number | null; cents?: number; name?: string; opening_cents?: number; is_reserve?: boolean;
  };
  onBackToPicker?: () => void;
  restoreFocus: () => void;
  save: (payload: Record<string, FormDataEntryValue | boolean | number>) => Promise<void>;
};

const kinds = [
  { value: 'expense', label: 'Despesa' },
  { value: 'income', label: 'Receita' },
  { value: 'transfer', label: 'Transferência' },
];
const frequencies: Record<string, string> = {
  weekly: 'Semanal', monthly: 'Mensal', quarterly: 'Trimestral', yearly: 'Anual',
};

export function Editor(props: Draft) {
  if (props.type === 'account') {
    return (
      <AccountEditor
        currency={props.currency}
        currencies={props.currencies}
        initial={props.initial}
        onBackToPicker={props.onBackToPicker}
        restoreFocus={props.restoreFocus}
        save={props.save}
      />
    );
  }
  return <MovementEditor {...props} />;
}

function MovementEditor({
  currency: initialCurrency, accounts, cards = [], categories, date, initial, onBackToPicker, restoreFocus, save,
}: Draft) {
  const editing = Boolean(initial);
  const summaryStep = 4;

  const initKind = initial?.kind ?? 'expense';
  const initDescription = initial?.description ?? '';
  const initCategory = categoryValue(initial);
  const initSource = String(initial?.account_id ?? (accounts.find((account) => account.currency === initialCurrency) ?? accounts[0])?.id ?? '');
  const initTarget = String(initial?.target_id ?? '');
  const initAmount = initial?.cents == null ? '' : (initial.cents / 100).toFixed(2);

  const [open, setOpen] = useState(true);
  const [step, setStep] = useState(editing ? summaryStep : 1);
  const [returnToSummary, setReturnToSummary] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [kind, setKind] = useState(initKind);
  const [description, setDescription] = useState(initDescription);
  const [category, setCategory] = useState(initCategory);
  const [source, setSource] = useState(initSource);
  const [target, setTarget] = useState(initTarget);
  const [count, setCount] = useState('1');
  const [recurring, setRecurring] = useState(false);
  const [frequency, setFrequency] = useState('monthly');
  const [selectedDate, setDate] = useState(date);
  const [amount, setAmount] = useState(initAmount);

  const options = categoryOptions(categories, kind, initKind === kind ? initial : undefined);
  const categoryName = options.find((item) => item.value === category)?.label ?? '';
  const transfer = kind === 'transfer';
  const repeatExpense = !initial && kind === 'expense' && recurring;
  const sourceAccount = accounts.find((account) => String(account.id) === source);
  const card = kind === 'expense' ? cards.find((item) => source === 'card:' + item.id) : undefined;
  const activeCurrency = card?.currency ?? sourceAccount?.currency ?? initialCurrency;
  const accountOptions = accounts.map((account) => ({
    value: String(account.id), label: account.name, description: account.currency,
  }));
  const sourceOptions = kind === 'expense' ? [...accountOptions, ...cards.map((item) => ({
    value: 'card:' + item.id, label: item.name, description: 'Cartão · ' + item.currency,
  }))] : accountOptions;
  const targetOptions = accountOptions.filter((account) => account.value !== source && account.description === sourceAccount?.currency);

  const dirty = kind !== initKind || description !== initDescription || category !== initCategory
    || source !== initSource || target !== initTarget || selectedDate !== date
    || amount !== initAmount || recurring || count !== '1';

  function jumpTo(targetStep: number) {
    setError('');
    setReturnToSummary(true);
    setStep(targetStep);
  }

  function validateStep(): string | null {
    if (step === 1) {
      if (!description.trim()) return 'Informe a descrição do lançamento.';
      if (!transfer && !categoryName) return 'Selecione uma categoria.';
    }
    if (step === 2) {
      if (!source) return 'Selecione a conta ou cartão.';
      if (transfer && !target) return 'Selecione outra conta da mesma moeda.';
      if (card && !repeatExpense) {
        const parcels = Number(count);
        if (!Number.isInteger(parcels) || parcels < 1 || parcels > 360) return 'Informe um número de parcelas entre 1 e 360.';
      }
    }
    if (step === 3) {
      if (!selectedDate) return 'Selecione a data.';
      const value = parseDecimal(amount);
      if (value === null || value <= 0) return 'Informe um valor maior que zero.';
    }
    return null;
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError('');
    if (step < summaryStep) {
      const validationError = validateStep();
      if (validationError) { setError(validationError); return; }
      if (returnToSummary) { setReturnToSummary(false); setStep(summaryStep); }
      else setStep((current) => current + 1);
      return;
    }
    const payload: Record<string, FormDataEntryValue | boolean | number> = {
      kind,
      description: description.trim(),
      category: transfer ? 'Transferência' : categoryName,
      ...(!transfer && category !== 'legacy' ? { category_id: Number(category) } : {}),
      occurred_on: selectedDate,
      account_id: source,
      target_id: transfer ? target : '',
      amount: amount.trim(),
      ...(card ? { card_id: String(card.id), count: repeatExpense ? '1' : count } : {}),
      ...(repeatExpense ? { frequency } : {}),
    };
    setSaving(true);
    try {
      await save(payload);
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
    1: [editing ? 'Editar identificação' : 'Novo lançamento', 'Informe o tipo, a descrição e a categoria.'],
    2: [transfer ? 'Contas da transferência' : 'Meio de pagamento', transfer ? 'Escolha a conta de origem e a de destino na mesma moeda.' : 'Selecione a conta ou cartão utilizado.'],
    3: ['Data e valor', repeatExpense ? 'Informe o primeiro vencimento e o valor por ciclo.' : 'Informe quando aconteceu e o valor.'],
    4: [editing ? 'Editar lançamento' : 'Resumo do lançamento', editing ? 'Clique em qualquer linha para ajustar antes de salvar.' : 'Confira os dados antes de gravar.'],
  };
  const [title, stepDescription] = headers[step];

  const targetAccount = accounts.find((account) => String(account.id) === target);
  const summaryItems: MultiStepSummaryItem[] = [
    { id: 'kind', label: 'Tipo', value: kinds.find((item) => item.value === kind)?.label ?? kind, onEdit: () => jumpTo(1) },
    { id: 'description', label: 'Descrição', value: description.trim() || '—', onEdit: () => jumpTo(1) },
    ...(!transfer ? [{ id: 'category', label: 'Categoria', value: categoryName || '—', onEdit: () => jumpTo(1) }] : []),
    {
      id: 'source',
      label: kind === 'expense' ? 'Meio de pagamento' : 'Conta de origem',
      value: card ? `${card.name} (Cartão)` : sourceAccount ? `${sourceAccount.name} · ${sourceAccount.currency}` : '—',
      onEdit: () => jumpTo(2),
    },
    ...(transfer ? [{ id: 'target', label: 'Conta de destino', value: targetAccount ? `${targetAccount.name} · ${targetAccount.currency}` : '—', onEdit: () => jumpTo(2) }] : []),
    ...(card && !repeatExpense && Number(count) > 1 ? [{ id: 'count', label: 'Parcelas', value: `${count}x`, onEdit: () => jumpTo(2) }] : []),
    ...(repeatExpense ? [{ id: 'frequency', label: 'Recorrência', value: frequencies[frequency] ?? frequency, onEdit: () => jumpTo(2) }] : []),
    { id: 'date', label: repeatExpense ? 'Primeiro vencimento' : 'Data', value: formatDateBR(selectedDate), onEdit: () => jumpTo(3) },
    { id: 'amount', label: repeatExpense ? 'Valor por ciclo' : 'Valor', value: formatMoneyInput(amount, activeCurrency), onEdit: () => jumpTo(3) },
    ...(card && selectedDate ? [{ id: 'bill-due', label: 'Vencimento estimado da fatura', value: formatDateBR(card.dueFor(selectedDate)) }] : []),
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
      description={stepDescription}
      step={step}
      totalSteps={summaryStep}
      stepKey={`movement-${step}`}
      onBack={handleBack}
      primaryLabel={step < summaryStep ? (returnToSummary ? 'Aplicar' : 'Continuar') : saving ? 'Salvando…' : editing ? 'Salvar alterações' : repeatExpense ? 'Agendar despesa' : 'Salvar lançamento'}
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
            <label htmlFor="movement-kind">Tipo</label>
            <CustomSelect id="movement-kind" value={kind} onValueChange={(value) => {
              if (value !== kind) setCategory('');
              setKind(value);
              if (value !== 'expense' && source.startsWith('card:')) setSource(accountOptions[0]?.value ?? '');
              if (value !== 'expense') setRecurring(false);
            }} options={kinds} />
          </div>
          <div className="editor-field">
            <label htmlFor="movement-description">Descrição</label>
            <Input id="movement-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={120} placeholder="Ex.: Supermercado, Salário" />
          </div>
          {!transfer && (
            <div className="editor-field">
              <label htmlFor="movement-category">Categoria</label>
              <CustomSelect id="movement-category" options={options} value={category}
                onValueChange={setCategory} disabled={!options.length} />
              {!options.length && <small>Cadastre uma categoria deste tipo em Categorias.</small>}
            </div>
          )}
        </>
      )}
      {step === 2 && (
        <>
          <div className="editor-field">
            <label htmlFor="movement-source">{kind === 'expense' ? 'Meio de pagamento' : 'Conta de origem'}</label>
            <CustomSelect id="movement-source" value={source} options={sourceOptions}
              onValueChange={(next) => { setSource(next); setTarget(''); }} />
          </div>
          {transfer && (
            <div className="editor-field">
              <label htmlFor="movement-target">Conta de destino</label>
              <CustomSelect id="movement-target" value={target} options={targetOptions} onValueChange={setTarget}
                disabled={!targetOptions.length} placeholder={targetOptions.length ? 'Selecione uma conta' : 'Nenhuma outra conta da mesma moeda'} />
            </div>
          )}
          {card && !repeatExpense && (
            <div className="editor-field">
              <label htmlFor="card-count">Número de parcelas</label>
              <Input id="card-count" type="number" min={1} max={360} value={count} onChange={(event) => setCount(event.target.value)} />
            </div>
          )}
          {!initial && kind === 'expense' && (
            <label className="transfer-toggle" htmlFor="movement-recurring">
              <Checkbox id="movement-recurring" checked={recurring} onCheckedChange={(checked) => setRecurring(checked === true)} />
              Despesa recorrente
            </label>
          )}
          {repeatExpense && (
            <div className="editor-field">
              <label htmlFor="movement-frequency">Frequência</label>
              <CustomSelect id="movement-frequency" value={frequency} onValueChange={setFrequency}
                options={Object.entries(frequencies).map(([value, label]) => ({ value, label }))} />
            </div>
          )}
        </>
      )}
      {step === 3 && (
        <>
          <div className="editor-field">
            <label htmlFor="movement-date">{repeatExpense ? 'Primeiro vencimento' : 'Data'}</label>
            <DatePicker id="movement-date" value={selectedDate} onChange={(_, ymd) => setDate(ymd)} clearable={false} presets={[]} />
          </div>
          <div className="editor-field">
            <label htmlFor="movement-amount">{repeatExpense ? `Valor por ciclo (${activeCurrency})` : `Valor (${activeCurrency})`}</label>
            <Input id="movement-amount" inputMode="decimal" placeholder="0,00" value={amount} onChange={(event) => setAmount(event.target.value)} />
          </div>
          {card && selectedDate && (
            <p className="budget-caption">Vencimento estimado da fatura em {formatDateBR(card.dueFor(selectedDate))}</p>
          )}
        </>
      )}
      {step === 4 && <MultiStepSummary items={summaryItems} />}
    </MultiStepModal>
  );
}
