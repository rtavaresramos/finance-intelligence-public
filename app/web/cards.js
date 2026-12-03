import { openCardActionDialog } from './card-dialogs.js';
import { expenseCycles } from './cash-flow-data.js';

const nextMonth = (value) => {
  const [year, month] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
};
const monthDay = (cycle, day) => {
  const [year, month] = cycle.split('-').map(Number);
  return cycle.slice(0, 8) + String(Math.min(day, new Date(Date.UTC(year, month, 0)).getUTCDate())).padStart(2, '0');
};
const daysFor = (card, cycle) => card.cycle_rules?.findLast((rule) => rule.effective_month <= cycle) ?? card;

export function cardCycle(card, day) {
  let cycle = day.slice(0, 7) + '-01';
  if (day >= monthDay(cycle, daysFor(card, cycle).close_day)) cycle = nextMonth(cycle);
  const rule = daysFor(card, cycle);
  return {
    cycle, closes_on: monthDay(cycle, rule.close_day),
    due_on: monthDay(rule.due_day <= rule.close_day ? nextMonth(cycle) : cycle, rule.due_day),
  };
}

export function cardReport(snapshot, today, end) {
  const { items = [], statements = [], charges = [], payments = [], recurring = [] } = snapshot ?? {};
  const cards = new Map(items.map((card) => [card.id, card]));
  const bills = new Map(statements.map((statement) => [statement.card_id + ':' + statement.cycle,
    { ...statement, estimated: 0, confirmedCharges: 0, paid: 0, charges: [], payments: [], occurrences: [] }]));
  const billIds = new Map([...bills.values()].map((bill) => [bill.id, bill]));
  const spending = [];
  const plannedSpending = [];
  for (const charge of charges) {
    const bill = billIds.get(charge.statement_id);
    bill.charges.push(charge);
    bill.confirmedCharges += charge.cents;
    bill.estimated += charge.cents;
    const date = charge.installment ? bill.due_on : charge.purchased_on;
    if (charge.category) (date <= today ? spending : plannedSpending).push({
      kind: 'expense', account_id: cards.get(bill.card_id).account_id, occurred_on: date,
      cents: charge.cents, category: charge.category, category_id: charge.category_id, description: charge.description,
    });
  }
  const settled = new Set();
  for (const payment of payments) {
    const bill = billIds.get(payment.statement_id);
    bill.paid += payment.cents;
    bill.payments.push(payment);
    settled.add(payment.movement_id);
  }
  const confirmed = new Set(charges.filter((charge) => charge.recurring_id).map((charge) =>
    charge.recurring_id + ':' + charge.occurrence_on));
  for (const rule of recurring) {
    if (rule.starts_on > end) continue;
    const card = cards.get(rule.card_id);
    const cycles = expenseCycles({
      frequency: rule.frequency, anchor_on: rule.starts_on, scheduled_on: rule.starts_on,
      next_on: rule.starts_on, expected_cents: rule.cents, base_cents: rule.cents,
    }, end);
    for (const cycle of cycles) {
      if (rule.ends_before && cycle.date >= rule.ends_before) continue;
      if (confirmed.has(rule.id + ':' + cycle.date)) continue;
      const dates = cardCycle(card, cycle.date);
      const key = card.id + ':' + dates.cycle;
      if (!bills.has(key)) bills.set(key, {
        ...dates, card_id: card.id, official_cents: null, estimated: 0,
        confirmedCharges: 0, paid: 0, charges: [], payments: [], occurrences: [],
      });
      const bill = bills.get(key);
      bill.estimated += cycle.cents ?? 0;
      bill.occurrences.push({ ...rule, date: cycle.date });
      if (rule.category && bill.official_cents == null) plannedSpending.push({
        kind: 'expense', account_id: card.account_id, occurred_on: cycle.date,
        cents: cycle.cents, category: rule.category, category_id: rule.category_id, description: rule.description,
      });
    }
  }
  const forecast = [];
  const exposure = new Map();
  for (const bill of bills.values()) {
    const card = cards.get(bill.card_id);
    bill.balance = (bill.official_cents ?? bill.estimated) - bill.paid;
    bill.adjustment = bill.official_cents == null ? 0 : bill.official_cents - bill.confirmedCharges;
    const recorded = (bill.official_cents ?? bill.confirmedCharges) - bill.paid;
    exposure.set(card.id, (exposure.get(card.id) ?? 0) + recorded);
    const pendingValue = bill.official_cents == null && bill.occurrences.some((item) => item.cents == null);
    if (bill.balance > 0 || pendingValue) forecast.push({
      account_id: card.account_id, currency: card.currency, occurred_on: bill.due_on,
      card_id: card.id, cycle: bill.cycle,
      description: 'Statement · ' + card.name, category: 'Statement settlement',
      cents: bill.balance > 0 ? bill.balance : null, kind: 'expense', forecast: true, cardBill: true,
    });
  }
  return { recurring, bills: [...bills.values()].sort((a, b) => a.due_on.localeCompare(b.due_on)), forecast, spending, plannedSpending, settled, exposure };
}

export function mountCards(panel, renderProfiles, openDialog, save, request, notify) {
  let state;
  panel.onclick = async (event) => {
    const button = event.target.closest('[data-card-action]');
    if (!button) return;
    const { cardAction, id } = button.dataset;
    const selectedState = state;
    try {
      const { items: categories } = ['installments', 'edit-series'].includes(cardAction)
        ? await request('/api/category-catalog') : { items: [] };
      if (button.isConnected && selectedState === state) {
        openCardActionDialog({ cardAction, id, state, openDialog, save, categories });
      }
    } catch (error) {
      notify(error.message);
    }
  };

  return function render(cards, accounts, report, today, preview = false) {
    state = { cards, accounts, report, today };
    renderProfiles(cards, accounts.length > 0, report, today, preview);
  };
}
