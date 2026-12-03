import { $, dateLabel, html, money } from './display.js';
import { inRange, shiftDay } from './cash-flow-data.js';

const decimal = (cents) => cents == null ? '' : (Number(cents) / 100).toFixed(2);
const button = (action, label, id = '') =>
  `<button type="button" class="finance-action" data-property-flow="${action}" data-id="${id}">${label}</button>`;
const field = (name, label, value = '', extra = {}) => ({ name, label, value, ...extra });

function remittanceDetail(row, accountNames) {
  const plan = row.remittance_plan;
  if (!plan || (row.complete && !plan.debit_on)) return '';
  const route = [accountNames.get(plan.origin_id), accountNames.get(plan.intermediary_id), row.account_name].join(' → ');
  if (plan.credited) return `<small>Remittance received · ${money(plan.credit_cents, 'BRL')} · ${html(route)}</small>`;
  const estimate = Math.round((plan.debit_cents ?? plan.euro_cents) * plan.reference_rate);
  const status = plan.debit_on ? 'Remittance in transit' : `Remittance expected on ${dateLabel(shiftDay(row.due_on, -plan.lead_days))}`;
  return `<small>${status} · ${html(route)} · ${money(plan.debit_cents ?? plan.euro_cents, 'EUR')}</small>
    <small>Estimated credit of ${money(estimate, 'BRL')} · reference exchange rate of ${dateLabel(plan.reference_on)}</small>`;
}

export function renderPropertyFlows({ page, data, propertyStatements, preview, ready, today, filter, currency, paginate }) {
  const visible = preview || ready;
  const statement = propertyStatements[0];
  const dates = data.property_due || [];
  const accounts = $('property-accounts');
  accounts.hidden = !visible || page !== 'contas' || !statement;
  if (!accounts.hidden) {
    const withValuation = statement.value_cents != null;
    const outstanding = money(statement.outstanding_cents, 'BRL');
    const paid = statement.payments.reduce((sum, payment) => sum + Number(payment.paid_cents), 0);
    const valuation = withValuation
      ? `<p>Valuation of ${dateLabel(statement.valued_on)} · ${money(statement.value_cents, 'BRL')} · ${html(statement.valuation_source)}</p>
        <p>Estimated net share · ${money(Math.round((statement.value_cents - statement.outstanding_cents) * Number(statement.share_percent ?? 100) / 100), 'BRL')}${Number(statement.share_percent) < 100 ? ` · share of ${Number(statement.share_percent).toLocaleString('pt-BR')}%` : ''}</p>`
      : '<p>Net share · To be determined</p>';
    accounts.innerHTML = `<div class="panel-header"><h2>Assets</h2><a href="#patrimonio">View property ↗</a></div>
      <strong>${html(statement.property_name)} · BRL</strong>
      <p>Contracted amount · ${money(statement.contract_cents, 'BRL')} · Total paid in statement · ${money(paid, 'BRL')}</p>
      <p>Outstanding balance on ${dateLabel(statement.as_of)} · ${outstanding}</p>${valuation}
      ${preview ? '' : button('valuation', 'Register valuation', statement.id)}`;
  }

  const remittances = $('remittances-panel');
  remittances.hidden = !visible || page !== 'contas';
  if (!remittances.hidden) {
    const rows = data.remittances || [];
    remittances.innerHTML = `<div class="panel-header"><h2>Remittances EUR → BRL</h2>${preview ? '' : button('remit', 'Register remittance')}</div>
      ${rows.length ? `<ul class="property-flow-list">${rows.map((row) => {
        const credit = row.credit_id
          ? `Credit · ${money(row.credit_cents, 'BRL')} on ${dateLabel(row.credit_on)} · Effective rate ${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 6 }).format(Number(row.credit_cents) / Number(row.debit_cents))} BRL/EUR${row.quoted_rate ? ` · Quoted rate ${Number(row.quoted_rate).toLocaleString('pt-BR', { maximumFractionDigits: 8 })} BRL/EUR` : ''}`
          : 'In transit';
        return `<li><strong>${html(row.origin)} → ${html(row.destination)}</strong>
          <small>${html(row.reference)} · ${html(row.source)}</small>
          <small>Debit · ${money(row.debit_cents, 'EUR')} on ${dateLabel(row.debit_on)}
            ${row.fee_cents ? ` · Fee ${money(row.fee_cents, 'EUR')} on ${dateLabel(row.fee_on)}` : ''}</small>
          <small>${credit}</small>${row.credit_id || preview ? '' : button('receive', 'Register credit', row.id)}</li>`;
      }).join('')}</ul>` : '<p>No remittance registered.</p>'}`;
  }

  const agenda = $('property-due-panel');
  const isProperty = page === 'patrimonio';
  const dueParent = $(isProperty ? 'property-due-tabpanel' : 'property-agenda-slot');
  if (agenda.parentElement !== dueParent) dueParent.append(agenda);
  agenda.classList.toggle('panel', !isProperty);
  agenda.classList.toggle('dashboard-widget', !isProperty);
  agenda.hidden = !visible || (isProperty ? !statement : page !== 'compromissos');
  if (!agenda.hidden) {
    const accountNames = new Map(data.accounts.map((account) => [account.id, account.name]));
    const filtered = dates.filter((row) => (!isProperty || !row.complete) && inRange(row.due_on, filter) && (currency === 'all' || row.currency === currency));
    const { items, controls } = paginate(filtered, isProperty ? 'propertyDue' : 'agendaPropertyDue',
      'Property installment pages', 10);
    agenda.innerHTML = `<div class="panel-header"><h2>Property installments</h2>
      ${isProperty && statement && !preview ? button('schedule', 'Register due date', statement.id) : '<a href="#patrimonio">View property ↗</a>'}</div>
      ${items.length ? `<ul class="property-flow-list">${items.map((row) => {
        const status = row.paid_cents > 0 ? 'Partial payment' : row.due_on < today ? 'Overdue' : 'Expected';
        const pending = row.remaining_cents == null ? 'Value to be defined' : money(row.remaining_cents, row.currency);
        return `<li><strong>Installment ${row.installment_number}</strong>
          <small>${dateLabel(row.due_on)} · ${html(row.account_name)}${row.complete ? '' : ` · ${status}`}</small>
          <small>${row.complete ? 'Paid' : 'Pending'} · ${row.complete ? money(row.paid_cents, row.currency) : pending}
            ${!row.complete && row.reserved_cents > 0 ? ` · Reserved ${money(row.reserved_cents, row.currency)}` : ''}</small>
          ${!row.complete && row.estimate_as_of ? `<small>Estimate of ${dateLabel(row.estimate_as_of)}</small>` : ''}
          ${remittanceDetail(row, accountNames)}
          ${row.complete || preview ? '' : button('estimate', 'Update estimate', row.id) + button('reserve', 'Adjust reserve', row.id) + button('pay', 'Review payment', row.id)}</li>`;
      }).join('')}</ul>${controls}` : '<p>No installment registered for this period.</p>'}`;
  }
}

export function mountPropertyFlows({ getData, getUi, isAvailable, request, load, today }) {
  const accountField = (name, label, currency, value = '') => field(name, label, value, {
    options: getData().accounts.filter((account) => account.currency === currency).map((account) => ({
      value: String(account.id), label: account.name,
    })),
  });
  const brl = (name, label, value) => accountField(name, label, 'BRL', value);
  const nubank = () => String(getData().accounts.find((a) => a.currency === 'BRL' && /nubank/i.test(a.name))?.id || '');
  const dialog = (config, path, message, payload = {}) => getUi().openRecordDialog({
    ...config,
    save: async (values) => {
      await request('/api/' + path, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...values, ...payload }),
      });
      await load(message);
    },
  });
  const moneyField = (name, label, value = '', optional = false, currency = 'BRL') =>
    field(name, label, value, { type: 'decimal', optional, currency });
  const dateField = (name, label, value = today) => field(name, label, value, { type: 'date' });
  const movementId = field('movement_id', 'Existing entry ID (optional)', '', { optional: true, type: 'number' });

  function reviewPayment(row) {
    if (!isAvailable()) return;
    dialog({
      title: 'Review property payment',
      description: `Installment ${row.installment_number} · ${row.account_name}. Enter the ID to link an existing debit or leave blank to create a new entry.`,
      confirmSummary: true, summaryTitle: 'Confirm property payment', confirmLabel: 'Confirm payment',
      fields: [movementId, dateField('occurred_on', 'Date of new debit'),
        moneyField('amount', 'Amount of new debit in BRL', decimal(row.remaining_cents), true)],
    }, 'property-due/pay', 'Property payment registered.', { id: row.id });
  }

  document.addEventListener('click', (event) => {
    const control = event.target.closest('button[data-property-flow]');
    if (!control || !isAvailable()) return;
    const id = Number(control.dataset.id);
    const action = control.dataset.propertyFlow;
    const row = getData().property_due?.find((item) => item.id === id);
    if (action === 'schedule') dialog({
      title: 'Register due date', description: 'Enter the installment details from the contract or invoice.',
      summaryTitle: 'Due date summary', confirmLabel: 'Register due date',
      steps: [
        {
          id: 'parcel', title: 'Installment identification', description: 'Enter group, number, and paying account.',
          fields: [field('group', 'Group in statement', '2', { type: 'number' }), field('number', 'Installment number', '', { type: 'number' }), brl('account_id', 'Paying account', nubank())],
        },
        {
          id: 'forecast', title: 'Due date and estimate', description: 'Enter the date and estimated amount in BRL.',
          fields: [dateField('due_on', 'Due date'), moneyField('amount', 'Estimated amount in BRL (optional)', '', true)],
        },
      ],
    }, 'property-due', 'Due date registered.', { statement_id: id });
    if (action === 'estimate' && row) dialog({
      title: 'Update installment estimate',
      description: 'Enter the updated total amount of the installment. What has already been paid will be deducted from the pending amount.',
      fields: [moneyField('amount', 'Novo valor total em BRL', decimal(row.expected_cents))],
    }, 'property-due/estimate', 'Estimate updated.', { id });
    if (action === 'reserve' && row) dialog({
      title: 'Adjust property reserve',
      description: 'The reserve reduces available funds. Use zero to release it.',
      fields: [moneyField('amount', 'Reserve amount in BRL', decimal(row.reserved_cents || row.remaining_cents))],
    }, 'property-due/reserve', 'Reserve updated.', { id });
    if (action === 'pay' && row) reviewPayment(row);
    if (action === 'valuation') dialog({
      title: 'Register property valuation',
      description: 'Enter the full valuation in BRL and its date.',
      summaryTitle: 'Valuation summary', confirmLabel: 'Save valuation',
      steps: [
        {
          id: 'value', title: 'Amount and date', description: 'Enter the full market value in BRL.',
          fields: [moneyField('amount', 'Market value in BRL'), dateField('valued_on', 'Valuation date')],
        },
        {
          id: 'criteria', title: 'Source and share', description: 'Use a smaller percentage when asset and debt are shared.',
          fields: [field('source', 'Valuation source'), field('share_percent', 'Share in asset and debt (%)', '100', { type: 'decimal' })],
        },
      ],
    }, 'property-valuations', 'Valuation registered.', { statement_id: id });
    if (action === 'remit') dialog({
      title: 'Register remittance',
      description: 'Cadastre uma remessa internacional EUR → BRL passo a passo.',
      summaryTitle: 'Remittance summary', confirmLabel: 'Register remittance',
      steps: [
        {
          id: 'receipt', title: 'Receipt', description: 'Enter the unique reference and intermediary.',
          fields: [field('reference', 'Unique receipt reference'), field('source', 'Intermediary or source', 'Wise')],
        },
        {
          id: 'accounts', title: 'Accounts involved', description: 'Select the source account in EUR and the destination in BRL.',
          fields: [accountField('account_id', 'Source account in EUR', 'EUR'), brl('target_id', 'Destination account in BRL', nubank())],
        },
        {
          id: 'values', title: 'Date and values in EUR', description: 'Enter the debit date, total debited, and fee.',
          fields: [dateField('occurred_on', 'Debit date'), moneyField('amount', 'Total debited in EUR', '', false, 'EUR'), moneyField('fee', 'Fee in EUR', '0.00', false, 'EUR')],
        },
        {
          id: 'links', title: 'Optional links', description: 'Link a property installment or existing entries, when applicable.',
          fields: [
            ...(getData().property_due ?? []).some((row) => row.remittance_plan && !row.complete && !row.remittance_plan.debit_on)
              ? [field('property_due_id', 'Property installment (optional)', '', {
                optional: true, options: [{ value: 'none', label: 'No link' }, ...(getData().property_due ?? [])
                  .filter((row) => row.remittance_plan && !row.complete && !row.remittance_plan.debit_on)
                  .map((row) => ({ value: String(row.id), label: `Installment ${row.installment_number} · ${dateLabel(row.due_on)}` }))],
              })] : [],
            movementId, field('fee_id', 'Fee ID debited separately (optional)', '', { optional: true, type: 'number' }),
          ],
        },
      ],
    }, 'remittances', 'Remittance registered in transit.');
    if (action === 'receive') {
      const remittance = (getData().remittances || []).find((item) => item.id === id);
      dialog({
        title: 'Register remittance credit',
        description: 'Confira o valor efetivamente creditado no destino em BRL.',
        confirmSummary: true, summaryTitle: 'Confirm remittance credit', confirmLabel: 'Register credit',
        fields: [
          dateField('occurred_on', 'Credit date'),
          moneyField('amount', 'Amount credited in BRL'),
          field('quoted_rate', 'Receipt exchange rate in BRL/EUR (optional)', '', { type: 'decimal', optional: true }),
          movementId,
        ],
        extraSummary: (values) => {
          if (!remittance?.debit_cents) return [];
          const normalized = Number(String(values.amount || '').replace(/\./g, '').replace(',', '.'));
          if (!Number.isFinite(normalized) || normalized <= 0) return [];
          const rate = (normalized * 100) / Number(remittance.debit_cents);
          return [{ id: 'effective-rate', label: 'Taxa efetiva calculada', value: `${rate.toLocaleString('pt-BR', { maximumFractionDigits: 6 })} BRL/EUR` }];
        },
      }, 'remittances/receive', 'Remittance credit registered.', { id });
    }
  });
  return { reviewPayment };
}
