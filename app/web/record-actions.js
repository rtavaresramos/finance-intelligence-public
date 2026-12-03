import { cardCycle } from './cards.js';
import { currencies, html, money } from './display.js';
import { icon } from './icons.js';

export function recordActions(ready, preview, resource, id, label) {
  if (!ready || preview) return '';
  return `<div class="record-actions"><button type="button" data-record="${resource}" data-id="${id}" data-operation="edit"
      aria-label="Edit ${html(label)}" data-hint="Edit" data-cursor-dot="button">${icon('edit')}</button>
    <button type="button" data-record="${resource}" data-id="${id}" data-operation="delete"
      aria-label="Delete ${html(label)}" data-hint="Delete" data-action-tone="danger" data-cursor-dot="button">${icon('trash')}</button></div>`;
}

export function createRecordEditor({ getState, getUi, setCurrency, currentPage, today,
  request, load, loadAudit, saveCard }) {
  async function changeRecord(resource, id, values) {
    await request(`/api/${resource}/${id}`, values ? {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values),
    } : { method: 'DELETE' });
    await load(values ? 'Changes saved.' : 'Record deleted.');
  }

  function confirmDelete(resource, id, label, description) {
    getUi().openRecordDialog({
      title: 'Delete record?',
      description: description || `${label} will be removed from your financial records.`,
      save: () => changeRecord(resource, id),
    });
  }

  async function handleRecordClick(event) {
    const { ready, preview, propertyStatements, datasetScope, movementPages, movementPage, data } = getState();
    const uiLab = getUi();
    const button = event.target.closest('button[data-record]');
    if (!button || !ready || preview) return;
    const { record: resource, id: rawId, operation } = button.dataset;
    const [idPart, , group, installment] = rawId.split('/');
    const id = Number(idPart);
    const items = resource === 'property-statements' ? propertyStatements
      : resource === 'movements' && datasetScope === 'movements' ? movementPages[movementPage]?.items : data[resource];
    const item = items?.find((row) => row.id === id);
    if (!item) return;
    const label = item.description || item.name || item.property_name;
    if (group && installment) {
      const payment = item.payments.find((row) => row.group === Number(group) && row.number === Number(installment));
      if (!payment) return;
      const submitLink = async (operation, values = {}) => {
        await request('/api/property-payments/' + operation, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ statement_id: id, group, number: installment, ...values }),
        });
        await load(operation === 'unlink' ? 'Payment unlinked.' : 'Payment linked to property.');
      };
      const amount = (value) => money(value, 'BRL');
      const reference = `Baixa no extrato em ${payment.paid_on.split('-').reverse().join('/')} · ${amount(payment.paid_cents)}.`;
      if (operation === 'components') {
        uiLab.openRecordDialog({
          title: 'Installment composition',
          description: reference + ' Use os valores discriminados no extrato do credor.',
          fields: [['principal', 'Principal'], ['interest', 'Interest'], ['charges', 'Charges']].map(([name, label]) => ({
            name, label: `${label} em BRL`, value: ((payment[name + '_cents'] || 0) / 100).toFixed(2), type: 'decimal',
          })),
          save: async (values) => {
            await request('/api/property-components', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...values, statement_id: id, group, number: installment }),
            });
            await load('Installment composition updated.');
          },
        });
        return;
      }
      if (operation === 'link') {
        const params = new URLSearchParams({ date: payment.paid_on, amount: payment.paid_cents });
        const result = await request('/api/property-payment-candidates?' + params).catch(() => null);
        if (!button.isConnected) return;
        if (!result || !result.items.length) {
          uiLab.notify(result ? 'No compatible debit found. Register or locate the debit in the statement.' : 'Could not query debits.', 'info');
          return;
        }
        const candidates = result.items;
        uiLab.openRecordDialog({
          title: 'Link payment to property',
          description: reference + ' Check the debit details. The selected entry will be classified as Assets.',
          confirmSummary: true, summaryTitle: 'Confirm link',
          confirmLabel: 'Link',
          fields: [{ name: 'movement_id', label: 'Existing debit in BRL', value: '', options: candidates.map((row) => ({
            value: String(row.id),
            label: `#${row.id} · ${row.account} · ${row.occurred_on.split('-').reverse().join('/')} · ${amount(row.cents)} · ${row.description}${row.cents !== payment.paid_cents ? ' · Amount differs from settlement' : ''}`,
          })) }],
          save: (values) => submitLink('link', { ...values, confirm_difference: true }),
        });
        return;
      }
      if (operation === 'create-payment') {
        const accounts = data.accounts.filter((account) => account.currency === 'BRL');
        if (!accounts.length) {
          uiLab.notify('Cadastre a conta pagadora em BRL.', 'info');
          return;
        }
        uiLab.openRecordDialog({
          title: 'Register new debit',
          description: reference + ' Use this action if the debit is missing from entries.',
          confirmSummary: true, summaryTitle: 'Confirm new debit',
          confirmLabel: 'Register and link',
          fields: [
            { name: 'account_id', label: 'Paying account in BRL', value: String(accounts[0]?.id ?? ''), options: accounts.map((account) => ({
              value: String(account.id), label: account.name,
            })) },
            { name: 'occurred_on', label: 'Debit date at bank', value: payment.paid_on, type: 'date' },
            { name: 'amount', label: 'Amount debited in BRL', value: (payment.paid_cents / 100).toFixed(2), type: 'decimal', currency: 'BRL' },
          ],
          save: (values) => submitLink('link', { ...values, confirm_difference: true }),
        });
        return;
      }
      if (operation === 'unlink') {
        uiLab.openRecordDialog({
          title: 'Unlink payment?',
          description: `Entry #${payment.movement_id} and its category will remain in Transactions.`,
          confirmLabel: 'Unlink',
          tone: 'warning',
          save: () => submitLink('unlink'),
        });
        return;
      }
      if (operation === 'delete') {
        confirmDelete(resource, rawId, '', 'The payment will be removed only from the property history.');
      } else {
        uiLab.openRecordDialog({
          title: 'Edit property payment',
          description: 'Atualize as datas e o valor baixado.',
          fields: [
            { name: 'due_on', label: 'Due date', value: payment.due_on, type: 'date' },
            { name: 'paid_on', label: 'Settlement date', value: payment.paid_on, type: 'date' },
            { name: 'amount', label: 'Amount settled in BRL', value: (payment.paid_cents / 100).toFixed(2), type: 'decimal' },
          ],
          save: (values) => changeRecord(resource, rawId, values),
        });
      }
      return;
    }
    if (operation === 'delete') {
      confirmDelete(resource, id, label, resource === 'property-statements'
        ? `The statement for ${label} and its payments will be deleted from Assets.` : undefined);
      return;
    }
    if (resource === 'property-statements') {
      const decimal = (value) => (value / 100).toFixed(2);
      uiLab.openRecordDialog({
        title: 'Edit property statement',
        description: 'Clique em qualquer linha para ajustar antes de salvar.',
        startAtSummary: true,
        confirmLabel: 'Save changes',
        steps: [
          {
            id: 'contract', title: 'Contract and dates', description: 'Update the identification and dates of the statement.',
            fields: [
              { name: 'property_name', label: 'Property name', value: label },
              { name: 'contract_on', label: 'Contract date', value: item.contract_on, type: 'date' },
              { name: 'as_of', label: 'Statement date', value: item.as_of, type: 'date' },
            ],
          },
          {
            id: 'position', title: 'Contractual position', description: 'Update open installments and amounts in BRL.',
            fields: [
              { name: 'outstanding_installments', label: 'Open installments', value: String(item.outstanding_installments), type: 'number' },
              { name: 'contract', label: 'Contracted amount in BRL', value: decimal(item.contract_cents), type: 'decimal', currency: 'BRL' },
              { name: 'outstanding', label: 'Outstanding balance in BRL', value: decimal(item.outstanding_cents), type: 'decimal', currency: 'BRL' },
            ],
          },
        ],
        save: (values) => changeRecord(resource, id, values),
      });
    } else {
      openEditor(resource === 'accounts' ? 'account' : 'movement', () => button.focus(), item);
    }
  }

  async function openEditor(type, restoreFocus, initial, onBackToPicker) {
    const { ready, preview } = getState();
    if (!ready || preview) return;
    let categories = [];
    if (type === 'movement') {
      try {
        ({ items: categories } = await request('/api/category-catalog'));
      } catch (error) {
        getUi().notify(error.message, 'error');
        return;
      }
    }
    const { data, activeCurrency } = getState();
    const cards = data.cards?.items || [];
    getUi().openEditor({
      cards: initial ? [] : cards.map((card) => ({ ...card, dueFor: (date) => {
        const cycle = cardCycle(card, date);
        return getState().data.cards.statements.find((bill) => bill.card_id === card.id && bill.cycle === cycle.cycle)?.due_on ?? cycle.due_on;
      } })),
      categories, type, restoreFocus, initial, onBackToPicker, currency: initial?.currency || activeCurrency, currencies,
      accounts: data.accounts, date: initial?.occurred_on || today,
      async save(payload) {
        const { data } = getState();
        if (payload.card_id) {
          await saveCard(payload.frequency ? '/recurring' : '/charge', {
            ...payload, card_id: Number(payload.card_id), count: Number(payload.count || 1),
          });
          return;
        }
        if (!initial && payload.kind === 'expense' && payload.frequency) {
          const account = data.accounts.find((item) => item.id === Number(payload.account_id));
          await request('/api/recurring-expense', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: payload.description, category_id: payload.category_id, account_id: account?.id,
              currency: account?.currency, date: payload.occurred_on, amount: payload.amount, frequency: payload.frequency }),
          });
          await load('Recurring expense scheduled.');
          return;
        }
        const resource = type === 'account' ? 'accounts' : 'movements';
        await request('/api/' + resource + (initial ? '/' + initial.id : ''), {
          method: initial ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const { data: currentData, activeCurrency } = getState();
        setCurrency(type === 'account' ? payload.currency :
          currentData.accounts.find((account) => account.id === Number(payload.account_id))?.currency || activeCurrency);
        await load(initial ? 'Changes saved.' : type === 'account' ? 'Account saved.' : 'Entry saved.');
        if (currentPage() === 'logs') void loadAudit();
      },
    });
  }

  return { changeRecord, confirmDelete, handleRecordClick, openEditor };
}
