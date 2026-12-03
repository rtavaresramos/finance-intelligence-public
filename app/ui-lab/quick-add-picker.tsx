import { CalendarClock, CircleCheck, CreditCard, Receipt, Wallet } from 'lucide-react';
import { useRef } from 'react';
import type { Addition } from './quick-actions';
import { MultiStepModal, MultiStepOptionList } from './vendor/components/ui/multi-step-modal';

export function QuickAddPicker({ hasAccounts, onSelect, onClose, restoreFocus }: {
  hasAccounts: boolean;
  onSelect: (type: Addition) => void;
  onClose: () => void;
  restoreFocus: () => void;
}) {
  const transitioning = useRef(false);
  const choose = (type: Addition) => {
    transitioning.current = true;
    onSelect(type);
  };

  return (
    <MultiStepModal
      open
      onOpenChange={(next) => { if (!next) onClose(); }}
      title="O que você quer adicionar?"
      description={hasAccounts
        ? 'Escolha o tipo de registro para iniciar o cadastro passo a passo.'
        : 'Cadastre uma conta primeiro para registrar lançamentos e previsões.'}
      step={1}
      totalSteps={1}
      stepKey="quick-add-picker"
      onCloseAutoFocus={(event) => {
        if (transitioning.current) {
          event.preventDefault();
          return;
        }
        event.preventDefault();
        restoreFocus();
      }}
    >
      <MultiStepOptionList options={[
        {
          id: 'movement',
          title: 'Lançamento',
          description: 'Despesa, receita, compra no cartão ou transferência.',
          icon: <Receipt className="size-4" aria-hidden="true" />,
          disabled: !hasAccounts,
          onSelect: () => choose('movement'),
        },
        {
          id: 'account',
          title: 'Conta',
          description: 'Conta bancária, carteira ou conta de reserva.',
          icon: <Wallet className="size-4" aria-hidden="true" />,
          onSelect: () => choose('account'),
        },
        {
          id: 'recurring',
          title: 'Receita recorrente',
          description: 'Salário ou entrada prevista na agenda financeira.',
          icon: <CalendarClock className="size-4" aria-hidden="true" />,
          disabled: !hasAccounts,
          onSelect: () => choose('recurring'),
        },
        {
          id: 'receipt',
          title: 'Recebimento',
          description: 'Confirmar um recebimento previsto na agenda.',
          icon: <CircleCheck className="size-4" aria-hidden="true" />,
          disabled: !hasAccounts,
          onSelect: () => choose('receipt'),
        },
        {
          id: 'credit',
          title: 'Crédito ou compra parcelada',
          description: 'Parcelamentos, faturas avulsas ou empréstimos.',
          icon: <CreditCard className="size-4" aria-hidden="true" />,
          disabled: !hasAccounts,
          onSelect: () => choose('credit'),
        },
      ]} />
    </MultiStepModal>
  );
}
