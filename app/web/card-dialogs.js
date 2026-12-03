import { shiftDay } from './cash-flow-data.js';

const amount = (cents) => (cents / 100).toFixed(2);
const field = (name, label, value = '', extra = {}) => ({ name, label, value: String(value ?? ''), ...extra });
const numberKeys = ['account_id', 'close_day', 'due_day', 'count', 'first_installment', 'movement_id', 'plan_id', 'category_id'];
const frequencies = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
];
const nextMonth = (value) => {
  const [year, month] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
};
const daysFor = (card, cycle) => card.cycle_rules?.findLast((rule) => rule.effective_month <= cycle) ?? card;

export function openCardActionDialog({ cardAction, id, state, openDialog, save, categories = [] }) {
  const { cards, accounts, report, today } = state;
  function categoryField(current) {
    const options = categories.filter((item) => item.kind === 'expense' && !item.archived_at)
      .map((item) => ({ value: String(item.id), label: item.name }));
    const value = String(current?.category_id ?? (current?.category ? 'legacy' : ''));
    if (current?.category && !options.some((option) => option.value === value)) {
      options.push({ value, label: current.category });
    }
    return field('category_id', 'Category', value, { options });
  }
  function launch(config, endpoint, payload) {
    openDialog({
      ...config,
      save: async (rawValues) => {
        const values = { ...rawValues };
        if (values.category_id === 'legacy') delete values.category_id;
        for (const key of numberKeys) {
          if (key in values && values[key] !== '') values[key] = Number(values[key]);
        }
        await save(endpoint, { ...values, ...payload });
      },
    });
  }

  if (cardAction === 'new') {
    const accountOptions = accounts.map((account) => ({ value: String(account.id), label: `${account.name} · ${account.currency}` }));
    launch({
      title: 'New card', description: 'Register a credit card step by step.',
      summaryTitle: 'Card summary', confirmLabel: 'Save card',
      steps: [
        {
          id: 'identity', title: 'New card', description: 'Enter the name, paying account, and total limit.',
          fields: [
            field('name', 'Name', '', { placeholder: 'E.g.: Nubank Ultravioleta' }),
            field('account_id', 'Paying account', accountOptions[0]?.value ?? '', { options: accountOptions }),
            field('limit', 'Total limit', '', { type: 'decimal', placeholder: '0.00' }),
          ],
        },
        {
          id: 'cycle', title: 'Statement cycle', description: 'Enter the closing and due days.',
          fields: [
            field('close_day', 'Closing day', '', { type: 'number', placeholder: '1 to 31' }),
            field('due_day', 'Due day', '', { type: 'number', placeholder: '1 to 31' }),
          ],
        },
        {
          id: 'opening', title: 'Opening statement (optional)', description: 'Fill in only if there is an outstanding balance on this card.',
          fields: [
            field('opening', 'Opening statement balance (optional)', '', { type: 'decimal', optional: true, placeholder: '0.00' }),
            field('opening_close', 'Opening statement closing', '', { type: 'date', optional: true }),
            field('opening_due', 'Opening statement due date', '', { type: 'date', optional: true }),
          ],
        },
      ],
    }, '', {});
    return;
  }
  if (cardAction === 'edit-card') {
    const card = cards.find((item) => item.id === Number(id));
    const rule = daysFor(card, nextMonth(today));
    launch({
      title: 'Edit card', description: 'Click any row to adjust before saving.',
      startAtSummary: true, confirmLabel: 'Save changes',
      steps: [
        {
          id: 'card', title: 'Card details', description: 'Update the name or total limit.',
          fields: [
            field('name', 'Name', card.name),
            field('limit', 'Total limit', amount(card.limit_cents), { type: 'decimal', currency: card.currency }),
          ],
        },
        {
          id: 'cycle', title: 'Novo ciclo', description: 'Defina novos dias de fechamento e vencimento.',
          fields: [
            field('close_day', 'Novo dia de fechamento', rule.close_day, { type: 'number' }),
            field('due_day', 'Novo dia de vencimento', rule.due_day, { type: 'number' }),
            field('effective_month', 'Future month to start the new cycle (optional)', '', { type: 'month', optional: true }),
          ],
        },
      ],
    }, '/update', { card_id: card.id });
    return;
  }
  if (cardAction === 'installments') {
    const card = cards.find((item) => item.id === Number(id));
    launch({
      title: 'Future installments of a purchase', description: 'Enter the details of the ongoing installment purchase.',
      summaryTitle: 'Installments summary', confirmLabel: 'Save installments',
      steps: [
        {
          id: 'purchase', title: 'Purchase details', description: 'Identify the purchase and when it was made.',
          fields: [field('description', 'Description'), categoryField(), field('occurred_on', 'Purchase date', today, { type: 'date' })],
        },
        {
          id: 'schedule', title: 'Remaining installments', description: 'Enter the installments still to be charged in future statements.',
          fields: [
            field('first_installment', 'Primeira parcela fora do saldo inicial', '', { type: 'number' }),
            field('count', 'Total installments of the purchase', '', { type: 'number' }),
            field('amount', 'Amount of each remaining installment', '', { type: 'decimal', currency: card?.currency }),
            field('cycle_month', 'Closing month of the first remaining installment', '', { type: 'month' }),
          ],
        },
      ],
    }, '/charge', { card_id: Number(id), per_installment: true });
    return;
  }
  if (cardAction === 'edit-series' || cardAction === 'stop-series') {
    const rule = report.recurring.find((item) => item.id === Number(id));
    const card = cards.find((item) => item.id === rule.card_id);
    if (cardAction === 'stop-series') {
      launch({
        title: 'End recurrence?', description: 'Previous charges remain on the statement.',
        confirmLabel: 'End recurrence', tone: 'warning',
        fields: [field('effective', 'Encerrar a partir de', shiftDay(today, 1), { type: 'date' })],
      }, '/recurring/update', { card_id: rule.card_id, series_id: rule.id, cancel: true });
    } else {
      launch({
        title: 'Change upcoming charges', description: 'Click any row to adjust before saving.',
        startAtSummary: true, confirmLabel: 'Save changes',
        steps: [
          {
            id: 'identity', title: 'Identification', description: 'Update description, category, or frequency.',
            fields: [
              field('description', 'Description', rule.description),
              categoryField(rule),
              field('frequency', 'Frequency', rule.frequency, { options: frequencies }),
            ],
          },
          {
            id: 'schedule', title: 'Amount and validity', description: 'Enter when the change takes effect and the amount.',
            fields: [
              field('effective', 'Date of first new charge', shiftDay(today, 1), { type: 'date' }),
              field('amount', 'Amount (optional)', rule.cents == null ? '' : amount(rule.cents), { type: 'decimal', optional: true, currency: card?.currency }),
            ],
          },
        ],
      }, '/recurring/update', { card_id: rule.card_id, series_id: rule.id, cancel: false });
    }
    return;
  }

  const [billIndex, itemIndex] = id.split(':').map(Number);
  const bill = report.bills[billIndex];
  const card = cards.find((item) => item.id === bill.card_id);
  const reference = bill.id ? { statement_id: bill.id } : { card_id: card.id, cycle: bill.cycle };
  if (cardAction === 'confirm') launch({
    title: 'Confirm official statement', description: 'Enter the dates and the closed total of the statement.',
    confirmSummary: true, summaryTitle: 'Confirm closing', confirmLabel: 'Confirm statement',
    fields: [
      field('closes_on', 'Fechamento', bill.closes_on, { type: 'date' }),
      field('due_on', 'Due date', bill.due_on, { type: 'date' }),
      field('amount', 'Official total', amount(bill.official_cents ?? bill.estimated), { type: 'decimal', currency: card.currency }),
    ],
  }, '/confirm', reference);
  if (cardAction === 'adjust') launch({
    title: 'Register adjustment', description: 'Use a negative value for refunds or statement credits.',
    confirmSummary: true, summaryTitle: 'Confirm adjustment', confirmLabel: 'Save adjustment',
    fields: [
      field('description', 'Description'),
      field('date', 'Date', today, { type: 'date' }),
      field('amount', 'Adjustment amount (negative for refund)', '', { type: 'decimal', allowNegative: true, currency: card.currency }),
    ],
  }, '/adjust', reference);
  if (cardAction === 'pay') launch({
    title: 'Register payment', description: 'Enter the effective date and paid amount of the statement.',
    confirmSummary: true, summaryTitle: 'Confirm payment', confirmLabel: 'Register payment',
    fields: [
      field('date', 'Effective date', today, { type: 'date' }),
      field('amount', 'Amount paid', amount(Math.max(0, bill.balance)), { type: 'decimal', currency: card.currency }),
    ],
  }, '/pay', { ...reference, request_key: crypto.randomUUID() });
  if (cardAction === 'link') launch({
    title: 'Link existing debit', description: 'Enter the number of the entry already recorded in the paying account.',
    confirmSummary: true, summaryTitle: 'Confirm link', confirmLabel: 'Link debit',
    fields: [field('movement_id', 'Entry number', '', { type: 'number' })],
  }, '/pay', { ...reference, request_key: crypto.randomUUID() });
  if (cardAction === 'unlink') launch({
    title: 'Unlink payment?', description: 'The statement balance will be recalculated. The bank entry will be preserved.',
    confirmLabel: 'Unlink', tone: 'warning',
  }, '/unlink', { ...reference, payment_id: bill.payments[itemIndex].id });
  if (cardAction === 'migrate') launch({
    title: 'Bring standalone statement', description: 'Enter the number of the standalone credit to bring to this statement.',
    confirmLabel: 'Trazer fatura',
    fields: [field('plan_id', 'Standalone credit number', '', { type: 'number' })],
  }, '/migrate', reference);
  if (cardAction === 'move') launch({
    title: 'Move purchase to another statement', description: 'Choose the destination closing month.',
    confirmLabel: 'Mover compra',
    fields: [field('cycle_month', 'Closing month', bill.cycle.slice(0, 7), { type: 'month' })],
  }, '/move', { card_id: card.id, charge_id: bill.charges[itemIndex].id });
  if (cardAction === 'occurrence') {
    const occurrence = bill.occurrences[itemIndex];
    launch({
      title: 'Reconcile recurring charge', description: 'Confirm the actual amounts charged on the statement.',
      summaryTitle: 'Charge summary', confirmLabel: 'Reconcile charge',
      steps: [
        {
          id: 'identity', title: 'Identification', description: 'Check the subscription description. The category will be inherited from the recurrence.',
          fields: [field('description', 'Description', occurrence.description)],
        },
        {
          id: 'details', title: 'Dates and charged amount', description: 'Enter the actual amount posted on the statement.',
          fields: [
            field('occurred_on', 'Purchase date', occurrence.date, { type: 'date' }),
            field('processed_on', 'Processing date (optional)', '', { type: 'date', optional: true }),
            field('amount', 'Charged amount', occurrence.cents == null ? '' : amount(occurrence.cents), { type: 'decimal', currency: card.currency }),
          ],
        },
      ],
    }, '/charge', { card_id: card.id, recurring_id: occurrence.id, occurrence_on: occurrence.date });
  }
}
