import { toast } from 'sonner';
import { useState, type FormEvent } from 'react';
import { DatePicker } from './vendor/components/ui/date-picker';
import { Input } from './vendor/components/ui/input';
import { MultiStepModal, MultiStepSummary, type MultiStepSummaryItem } from './vendor/components/ui/multi-step-modal';
import { CustomSelect } from './vendor/components/ui/select';
import { formatDateBR, formatMoneyInput, formatMonthBR, parseDecimal } from './wizard-helpers';

export type RecordField = {
  name: string;
  label: string;
  value?: string;
  type?: 'text' | 'date' | 'decimal' | 'number' | 'month';
  optional?: boolean;
  currency?: string;
  allowNegative?: boolean;
  placeholder?: string;
  options?: { value: string; label: string }[];
};

export type RecordStep = {
  id: string;
  title: string;
  description?: string;
  fields: RecordField[];
};

export type RecordDialogProps = {
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: 'danger' | 'warning';
  fields?: RecordField[];
  steps?: RecordStep[];
  confirmSummary?: boolean;
  summaryTitle?: string;
  summaryDescription?: string;
  startAtSummary?: boolean;
  extraSummary?: (values: Record<string, string>) => { id: string; label: string; value: string }[];
  save: (values: Record<string, string>) => Promise<void>;
  close?: () => void;
};

export function RecordDialog({
  title, description, fields, steps: providedSteps, confirmSummary, summaryTitle, summaryDescription,
  startAtSummary = false, extraSummary, save, close, confirmLabel, tone,
}: RecordDialogProps) {
  const formSteps: RecordStep[] = providedSteps?.length
    ? providedSteps
    : fields?.length
      ? [{ id: 'details', title, description, fields }]
      : [];
  const hasSummary = formSteps.length > 1 || Boolean(confirmSummary && formSteps.length === 1);
  const totalSteps = Math.max(1, formSteps.length + (hasSummary ? 1 : 0));
  const summaryStep = formSteps.length + 1;
  const isConfirmOnly = formSteps.length === 0;
  const effectiveTone = tone ?? (isConfirmOnly ? 'danger' : undefined);

  const allFields = formSteps.flatMap((item) => item.fields);
  const initialValues = Object.fromEntries(allFields.map((field) => [field.name, field.value ?? '']));

  const [open, setOpen] = useState(true);
  const [step, setStep] = useState(hasSummary && startAtSummary ? summaryStep : 1);
  const [returnToSummary, setReturnToSummary] = useState(false);
  const [values, setValues] = useState<Record<string, string>>(initialValues);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const dirty = allFields.some((field) => (values[field.name] ?? '') !== (initialValues[field.name] ?? ''));
  const isSummary = hasSummary && step === summaryStep;
  const currentStep = !isConfirmOnly && !isSummary ? formSteps[step - 1] : undefined;

  function updateField(name: string, next: string) {
    setValues((current) => ({ ...current, [name]: next }));
  }

  function validateCurrentStep(): string | null {
    if (!currentStep) return null;
    for (const field of currentStep.fields) {
      const raw = (values[field.name] ?? '').trim();
      if (!field.optional && !raw) {
        return `Preencha "${field.label}" para continuar.`;
      }
      if (!raw) continue;
      if (field.type === 'decimal') {
        const parsed = parseDecimal(raw);
        if (parsed === null) return `Informe um número válido em "${field.label}".`;
        if (!field.allowNegative && parsed < 0) return `"${field.label}" não pode ser negativo.`;
      } else if (field.type === 'number') {
        if (!/^-?\d+$/.test(raw)) return `Informe um número inteiro em "${field.label}".`;
      }
    }
    return null;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    if (!isConfirmOnly && !isSummary) {
      const validation = validateCurrentStep();
      if (validation) { setError(validation); return; }
      if (hasSummary) {
        if (returnToSummary) { setReturnToSummary(false); setStep(summaryStep); }
        else setStep((current) => current + 1);
        return;
      }
    }
    setBusy(true);
    try {
      await save(values);
      setOpen(false);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message : 'Não foi possível concluir a ação.';
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  function formatSummaryValue(field: RecordField): string {
    const raw = (values[field.name] ?? '').trim();
    if (!raw) return field.optional ? 'Não informado' : '—';
    if (field.options) return field.options.find((item) => item.value === raw)?.label ?? raw;
    if (field.type === 'date') return formatDateBR(raw);
    if (field.type === 'month') return formatMonthBR(raw);
    if (field.type === 'decimal' && field.currency) return formatMoneyInput(raw, field.currency);
    return raw;
  }

  const summaryItems: MultiStepSummaryItem[] = isSummary
    ? [
        ...formSteps.flatMap((group, stepIndex) =>
          group.fields
            .filter((field) => !field.optional || (values[field.name] ?? '').trim() !== '')
            .map((field) => ({
              id: field.name,
              label: field.label,
              value: formatSummaryValue(field),
              onEdit: () => {
                setError('');
                setReturnToSummary(true);
                setStep(stepIndex + 1);
              },
            })),
        ),
        ...(extraSummary ? extraSummary(values) : []),
      ]
    : [];

  const activeTitle = isSummary
    ? (summaryTitle ?? (startAtSummary ? title : 'Resumo'))
    : (currentStep?.title ?? title);
  const activeDescription = isSummary
    ? (summaryDescription ?? (startAtSummary ? 'Clique em qualquer linha para ajustar antes de salvar.' : 'Confira os dados antes de confirmar.'))
    : (currentStep?.description ?? description);

  const handleBack = isConfirmOnly
    ? undefined
    : isSummary && startAtSummary
      ? undefined
      : step > 1 || returnToSummary
        ? () => {
            setError('');
            if (returnToSummary) { setReturnToSummary(false); setStep(summaryStep); }
            else setStep((current) => Math.max(1, current - 1));
          }
        : undefined;

  const primaryLabel = isConfirmOnly
    ? (busy ? 'Processando…' : (confirmLabel ?? 'Excluir'))
    : hasSummary && !isSummary
      ? (returnToSummary ? 'Aplicar' : 'Continuar')
      : busy ? 'Salvando…' : (confirmLabel ?? 'Salvar');

  return (
    <MultiStepModal
      open={open}
      onOpenChange={(next) => { if (!busy) setOpen(next); }}
      title={activeTitle}
      description={activeDescription}
      step={step}
      totalSteps={totalSteps}
      stepKey={`record-${step}`}
      onBack={handleBack}
      primaryLabel={primaryLabel}
      primaryType="submit"
      primaryTone={effectiveTone}
      cancelLabel={isConfirmOnly || effectiveTone ? 'Cancelar' : undefined}
      busy={busy}
      dirty={dirty}
      error={error}
      onFormSubmit={submit}
      onCloseAutoFocus={() => close?.()}
    >
      {currentStep?.fields.map((field) => {
        const value = values[field.name] ?? '';
        return (
          <div className="editor-field" key={field.name}>
            <label htmlFor={`record-${field.name}`}>{field.label}</label>
            {field.options ? (
              <CustomSelect
                id={`record-${field.name}`}
                value={value}
                onValueChange={(next) => updateField(field.name, next)}
                placeholder="Selecione…"
                options={field.options}
              />
            ) : field.type === 'date' ? (
              <DatePicker
                id={`record-${field.name}`}
                value={value}
                clearable={Boolean(field.optional)}
                presets={[]}
                onChange={(_, date) => updateField(field.name, date)}
              />
            ) : (
              <Input
                id={`record-${field.name}`}
                type={field.type === 'number' || field.type === 'month' ? field.type : 'text'}
                inputMode={field.type === 'decimal' ? 'decimal' : field.type === 'number' ? 'numeric' : undefined}
                placeholder={field.placeholder}
                value={value}
                onChange={(event) => updateField(field.name, event.target.value)}
              />
            )}
          </div>
        );
      })}
      {isSummary && <MultiStepSummary items={summaryItems} />}
    </MultiStepModal>
  );
}
