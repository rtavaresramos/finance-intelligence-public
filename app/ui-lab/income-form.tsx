import { SkeletonRows } from './loading-skeleton';
import { toast } from 'sonner';
import { useEffect, useState, type FormEvent } from 'react';
import type { Account } from './editor';
import { categoryValue, useCategoryOptions } from './category-options';
import { DatePicker } from './vendor/components/ui/date-picker';
import { Input } from './vendor/components/ui/input';
import { MultiStepModal, MultiStepSummary, type MultiStepSummaryItem } from './vendor/components/ui/multi-step-modal';
import { CustomSelect } from './vendor/components/ui/select';
import { formatDateBR, formatMoneyInput, parseDecimal } from './wizard-helpers';

export type Series = {
  id: number; version: number; name: string; frequency: string; next_on: string;
  account_id: number; source_id: number | null; direction: 'income' | 'expense'; category: string | null; category_id?: number | null;
  expected_cents: number | null; account_name: string; currency: string;
};
export type IncomeSelection =
  | { mode: 'create' }
  | { mode: 'update' | 'edit'; series: Series }
  | { mode: 'receipt'; series?: Series };

export const incomeFrequencies = { once: 'Pontual', weekly: 'Semanal', monthly: 'Mensal', quarterly: 'Trimestral', yearly: 'Anual' };
const toOptions = (items: Record<string, string>) => Object.entries(items).map(([value, label]) => ({ value, label }));
const todayISO = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());

function useIncomeSeries(enabled: boolean) {
  const [rows, setRows] = useState<Series[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setFailed(false);
    fetch('/api/recurring-income', { signal: controller.signal }).then((response) => {
      if (!response.ok) throw new Error();
      return response.json();
    }).then((payload) => { if (!controller.signal.aborted) setRows(payload.items); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [enabled]);
  return { rows, failed };
}

export function IncomeForm({ selection, accounts, close, saved, onBackToPicker, restoreFocus }: {
  selection: IncomeSelection; accounts: Account[]; close: () => void; saved: () => void;
  onBackToPicker?: () => void; restoreFocus?: () => void;
}) {
  const { mode } = selection;
  const pickReceipt = mode === 'receipt' && !selection.series;
  const { rows, failed } = useIncomeSeries(pickReceipt);
  const [seriesId, setSeriesId] = useState('');
  const series = pickReceipt ? rows?.find((row) => String(row.id) === seriesId)
    : selection.mode === 'create' ? undefined : selection.series;

  const seriesForm = mode === 'create' || mode === 'edit';
  const totalSteps = seriesForm ? 3 : pickReceipt ? 3 : 2;
  const [step, setStep] = useState(mode === 'edit' ? totalSteps : 1);
  const [returnToSummary, setReturnToSummary] = useState(false);

  const initName = series?.name ?? '';
  const initCategory = categoryValue(series);
  const initDestination = String(series?.account_id ?? accounts[0]?.id ?? '');
  const initSource = series?.source_id ? String(series.source_id) : 'external';
  const initFrequency = series?.frequency ?? 'monthly';
  const initDate = mode === 'edit' && series ? series.next_on : mode === 'update' ? '' : todayISO();
  const initAmount = mode !== 'update' && series?.expected_cents != null ? (series.expected_cents / 100).toFixed(2) : '';

  const [name, setName] = useState(initName);
  const [category, setCategory] = useState(initCategory);
  const [destination, setDestination] = useState(initDestination);
  const [source, setSource] = useState(initSource);
  const [frequency, setFrequency] = useState(initFrequency);
  const [scope, setScope] = useState('cycle');
  const [date, setDate] = useState(initDate);
  const [amount, setAmount] = useState(initAmount);
  const [movementId, setMovementId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const expense = series?.direction === 'expense';
  const classified = source === 'external';
  const { options, message: categoryMessage } = useCategoryOptions(seriesForm, expense ? 'expense' : 'income', series);
  const categoryName = options.find((item) => item.value === category)?.label;
  const categoryRequired = classified && (mode === 'create' || expense || Boolean(series?.source_id));
  const account = accounts.find((item) => String(item.id) === destination);
  const activeCurrency = series?.currency ?? account?.currency ?? 'EUR';
  const accountOptions = accounts.map((item) => ({ value: String(item.id), label: `${item.name} · ${item.currency}` }));
  const incomeRows = rows?.filter((row) => row.direction !== 'expense') ?? [];

  const dirty = seriesForm
    ? name !== initName || category !== initCategory || destination !== initDestination || source !== initSource
      || frequency !== initFrequency || date !== initDate || amount !== initAmount
    : Boolean(seriesId || date !== initDate || amount !== initAmount || movementId.trim() || scope !== 'cycle');

  function jumpTo(target: number) {
    setError('');
    setReturnToSummary(true);
    setStep(target);
  }

  function validateStep(): string | null {
    if (seriesForm) {
      if (step === 1) {
        if (!name.trim()) return 'Informe um nome para a previsão.';
        if (categoryRequired && !categoryName) return 'Selecione uma categoria ativa.';
        if (!destination) return 'Selecione a conta.';
      }
      if (step === 2) {
        if (!date) return 'Selecione a data.';
        if (amount.trim()) {
          const parsed = parseDecimal(amount);
          if (parsed === null || parsed <= 0) return 'Informe um valor previsto maior que zero.';
        } else if (expense) {
          return 'Informe o valor previsto da despesa.';
        }
      }
      return null;
    }
    if (pickReceipt && step === 1) {
      if (!series) return 'Selecione uma receita recorrente para continuar.';
      return null;
    }
    if (mode === 'receipt') {
      if (!date) return 'Informe a data efetiva.';
      const parsed = parseDecimal(amount);
      if (parsed === null || parsed <= 0) return 'Informe um valor maior que zero.';
      if (movementId.trim() && !/^\d+$/.test(movementId.trim())) return 'Informe apenas números para o ID do lançamento.';
    }
    if (mode === 'update' && amount.trim()) {
      const parsed = parseDecimal(amount);
      if (parsed === null || parsed <= 0) return 'Informe um valor previsto maior que zero.';
    }
    return null;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (step < totalSteps) {
      const validation = validateStep();
      if (validation) { setError(validation); return; }
      if (pickReceipt && step === 1 && series) {
        setAmount(series.expected_cents != null ? (series.expected_cents / 100).toFixed(2) : '');
      }
      if (returnToSummary) { setReturnToSummary(false); setStep(totalSteps); }
      else setStep((current) => current + 1);
      return;
    }
    if (mode !== 'create' && !series) return;
    const cleanAmount = amount.trim() || null;
    const cleanId = movementId.trim();
    const payload = seriesForm
      ? {
          name: name.trim(), frequency, account_id: Number(destination), currency: account?.currency,
          source_id: source === 'external' ? null : Number(source), date, amount: cleanAmount,
          version: series?.version,
          ...(classified && category && category !== 'legacy' ? { category_id: Number(category) } : {}),
        }
      : {
          series_id: series?.id, version: series?.version, cycle_date: series?.next_on, date: date || null,
          amount: cleanAmount, ...(mode === 'update' ? { scope } : { movement_id: cleanId ? Number(cleanId) : null }),
        };
    setBusy(true);
    try {
      const response = await fetch('/api/recurring-income' + (mode === 'edit' ? '/' + series?.id : mode === 'create' ? '' : '/' + mode), {
        method: mode === 'edit' ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      saved();
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : 'Não foi possível salvar.';
      setError(message);
      toast.error(message);
    } finally { setBusy(false); }
  }

  const isSummary = step === totalSteps;
  const title = isSummary
    ? ({ edit: expense ? 'Editar despesa recorrente' : 'Editar previsão', create: 'Resumo da receita', update: 'Confirmar ajuste', receipt: expense ? 'Confirmar pagamento' : 'Confirmar recebimento' }[mode])
    : seriesForm
      ? (step === 1 ? (mode === 'edit' ? 'Editar identificação' : 'Nova receita recorrente') : 'Agenda e valor')
      : mode === 'update' ? 'Ajustar previsão'
      : (pickReceipt && step === 1 ? 'Escolher receita' : expense ? 'Registrar pagamento' : 'Registrar recebimento');

  const description = isSummary
    ? (mode === 'edit' ? 'Clique em qualquer linha para ajustar antes de salvar.' : 'Confira os dados antes de confirmar.')
    : series ? `${series.name} · ${series.currency} · ${formatDateBR(series.next_on)}`
    : pickReceipt ? 'Selecione a receita recorrente que você recebeu.'
    : 'Cadastre a previsão para acompanhar na agenda.';

  const sourceLabel = source === 'external' ? 'Externa' : (accounts.find((item) => String(item.id) === source)?.name ?? 'Externa');
  const summaryItems: MultiStepSummaryItem[] = seriesForm
    ? [
        { id: 'name', label: 'Nome', value: name.trim() || '—', onEdit: () => jumpTo(1) },
        { id: 'category', label: 'Categoria', value: classified ? categoryName ?? '—' : 'Transferência', onEdit: () => jumpTo(1) },
        { id: 'dest', label: expense ? 'Conta pagadora' : 'Conta de destino', value: account ? `${account.name} · ${account.currency}` : '—', onEdit: () => jumpTo(1) },
        ...(!expense ? [{ id: 'source', label: 'Origem', value: sourceLabel, onEdit: () => jumpTo(1) }] : []),
        { id: 'freq', label: 'Frequência', value: incomeFrequencies[frequency as keyof typeof incomeFrequencies] ?? frequency, onEdit: () => jumpTo(2) },
        { id: 'date', label: expense ? 'Primeiro vencimento' : 'Primeiro recebimento', value: formatDateBR(date), onEdit: () => jumpTo(2) },
        { id: 'amount', label: 'Valor previsto', value: amount.trim() ? formatMoneyInput(amount, activeCurrency) : 'Variável (a definir)', onEdit: () => jumpTo(2) },
      ]
    : mode === 'update'
      ? [
          { id: 'series', label: 'Previsão', value: series?.name ?? '—' },
          { id: 'scope', label: 'Aplicar a', value: scope === 'cycle' ? 'Apenas este ciclo' : 'Este ciclo e os próximos', onEdit: () => jumpTo(1) },
          { id: 'date', label: 'Nova data', value: date ? formatDateBR(date) : 'Manter atual', onEdit: () => jumpTo(1) },
          { id: 'amount', label: 'Valor previsto', value: amount.trim() ? formatMoneyInput(amount, activeCurrency) : 'Variável', onEdit: () => jumpTo(1) },
        ]
      : [
          { id: 'series', label: expense ? 'Despesa' : 'Receita', value: series ? `${series.name} · ${series.account_name}` : '—', onEdit: pickReceipt ? () => jumpTo(1) : undefined },
          { id: 'date', label: 'Data efetiva', value: formatDateBR(date), onEdit: () => jumpTo(pickReceipt ? 2 : 1) },
          { id: 'amount', label: expense ? 'Valor pago' : 'Valor recebido', value: formatMoneyInput(amount, activeCurrency), onEdit: () => jumpTo(pickReceipt ? 2 : 1) },
          ...(series?.category || series?.source_id ? [{ id: 'category', label: 'Categoria', value: series.source_id ? 'Transferência' : series.category ?? '—' }] : []),
          { id: 'link', label: 'Vínculo', value: movementId.trim() ? `Lançamento #${movementId.trim()}` : 'Criar novo lançamento', onEdit: () => jumpTo(pickReceipt ? 2 : 1) },
        ];

  const handleBack = step === 1
    ? onBackToPicker
    : (mode === 'edit' && isSummary)
      ? undefined
      : () => {
          setError('');
          if (returnToSummary) { setReturnToSummary(false); setStep(totalSteps); }
          else setStep((current) => Math.max(1, current - 1));
        };

  return (
    <MultiStepModal
      open
      onOpenChange={(open) => { if (!open && !busy) close(); }}
      title={title}
      description={description}
      step={step}
      totalSteps={totalSteps}
      stepKey={`income-${mode}-${step}`}
      onBack={handleBack}
      primaryLabel={
        !isSummary ? (returnToSummary ? 'Aplicar' : 'Continuar')
        : busy ? 'Salvando…'
        : mode === 'edit' ? 'Salvar alterações'
        : mode === 'receipt' ? (expense ? 'Confirmar pagamento' : 'Confirmar recebimento')
        : 'Salvar previsão'
      }
      primaryType="submit"
      primaryDisabled={pickReceipt && step === 1 && !series}
      busy={busy}
      dirty={dirty}
      error={error}
      onFormSubmit={submit}
      onCloseAutoFocus={restoreFocus && ((event) => { event.preventDefault(); restoreFocus(); })}
    >
      {seriesForm && step === 1 && (
        <>
          <div className="editor-field">
            <label htmlFor="income-name">Nome</label>
            <Input id="income-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} placeholder={expense ? 'Ex.: Aluguel' : 'Ex.: Salário'} />
          </div>
          <div className="editor-field">
            <label htmlFor="income-destination">{expense ? 'Conta pagadora' : 'Conta de destino'}</label>
            <CustomSelect id="income-destination" options={accountOptions} value={destination}
              onValueChange={(value) => { setDestination(value); setSource('external'); }} />
          </div>
          {!expense && (
            <div className="editor-field">
              <label htmlFor="income-source">Origem</label>
              <CustomSelect id="income-source" value={source} onValueChange={setSource} options={[
                { value: 'external', label: 'Externa' },
                ...accountOptions.filter((item) => item.value !== destination
                  && accounts.find((entry) => String(entry.id) === item.value)?.currency === account?.currency),
              ]} />
            </div>
          )}
          {classified && (
            <div className="editor-field">
              <label htmlFor="series-category">Categoria</label>
              <CustomSelect id="series-category" value={category} options={options}
                onValueChange={setCategory} disabled={!options.length} placeholder="Selecione uma categoria" />
              {!options.length && <small role="status">{categoryMessage}</small>}
            </div>
          )}
        </>
      )}
      {seriesForm && step === 2 && (
        <>
          <div className="editor-field">
            <label htmlFor="income-frequency">Frequência</label>
            <CustomSelect id="income-frequency" value={frequency} onValueChange={setFrequency} options={toOptions(incomeFrequencies)} />
          </div>
          <div className="editor-field">
            <label htmlFor="income-date">{expense ? 'Primeiro vencimento' : 'Primeiro recebimento'}</label>
            <DatePicker id="income-date" value={date} onChange={(_, value) => setDate(value)} clearable={false} presets={[]} />
          </div>
          <div className="editor-field">
            <label htmlFor="income-amount">Valor previsto ({activeCurrency}){!expense ? ' (opcional)' : ''}</label>
            <Input id="income-amount" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00" />
          </div>
        </>
      )}
      {pickReceipt && step === 1 && (
        failed ? <p role="alert" className="text-sm text-destructive">Não foi possível carregar as receitas recorrentes.</p>
        : !rows ? <SkeletonRows count={2} />
        : !incomeRows.length ? <p className="text-sm text-muted-foreground">Nenhuma receita recorrente cadastrada.</p>
        : (
          <div className="editor-field">
            <label htmlFor="receipt-series">Receita recorrente</label>
            <CustomSelect id="receipt-series" value={seriesId} onValueChange={(value) => { setSeriesId(value); setError(''); }} disabled={busy}
              placeholder="Selecione uma receita" options={incomeRows.map((row) => ({
                value: String(row.id),
                label: `${row.name} · ${row.account_name} · ${row.currency} · ${formatDateBR(row.next_on)}`,
              }))} />
          </div>
        )
      )}
      {!seriesForm && !isSummary && (!pickReceipt || step === 2) && (
        <>
          {mode === 'update' && (
            <div className="editor-field">
              <label htmlFor="income-scope">Aplicar a</label>
              <CustomSelect id="income-scope" value={scope} onValueChange={setScope}
                options={toOptions({ cycle: 'Apenas este ciclo', future: 'Este ciclo e os próximos' })} />
            </div>
          )}
          <div className="editor-field">
            <label htmlFor="income-date">{mode === 'receipt' ? 'Data efetiva' : 'Nova data (opcional)'}</label>
            <DatePicker id="income-date" value={date} onChange={(_, value) => setDate(value)} clearable={mode === 'update'} presets={[]} />
          </div>
          <div className="editor-field">
            <label htmlFor="income-amount">{mode === 'receipt' ? (expense ? `Valor pago (${activeCurrency})` : `Valor recebido (${activeCurrency})`) : `Valor previsto (${activeCurrency})`}</label>
            <Input id="income-amount" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0,00" />
          </div>
          {mode === 'receipt' && (
            <div className="editor-field">
              <label htmlFor="income-link">ID do lançamento existente (opcional)</label>
              <Input id="income-link" inputMode="numeric" value={movementId} onChange={(event) => setMovementId(event.target.value)} placeholder="Vincular em vez de criar novo" />
            </div>
          )}
        </>
      )}
      {isSummary && <MultiStepSummary items={summaryItems} />}
    </MultiStepModal>
  );
}
