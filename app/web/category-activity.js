import { cardReport } from './cards.js';
import { expenseCycles, inRange, monthRange, shiftDay } from './cash-flow-data.js';

export function recurringForecasts(series, end) {
  return series.flatMap((item) => {
    const cycles = end ? expenseCycles(item, end) : [{ date: item.next_on, cents: item.expected_cents }];
    return cycles.map((cycle) => ({
      ...item, account_id: item.source_id || item.account_id, target_id: item.source_id ? item.account_id : null,
      occurred_on: cycle.date, description: item.name, category: item.category || 'Financial calendar',
      cents: cycle.cents, kind: item.source_id ? 'transfer' : item.direction || 'income', forecast: true,
    }));
  });
}

export function creditForecasts(plans) {
  return plans.filter((plan) => !plan.cancelled_at)
    .flatMap((plan) => plan.installments.filter((item) => item.movement_id == null && !item.paid_before_tracking).map((item) => ({
      account_id: plan.account_id, occurred_on: item.due_on, category: plan.category, category_id: plan.category_id,
      description: `${plan.name} · parcela ${item.number}/${plan.installments.length}`,
      cents: item.cents, kind: 'expense', forecast: true, credit: true,
    })));
}

export function propertyForecasts(dues, categoryId) {
  return dues.filter((item) => !item.complete).map((item) => ({
    account_id: item.account_id, occurred_on: item.due_on, cents: item.remaining_cents,
    kind: 'expense', category: 'Assets', category_id: categoryId,
    description: `Property · installment ${item.installment_number}`, forecast: true,
  }));
}

export function propertyRemittanceForecasts(dues) {
  return dues.flatMap((due) => {
    const plan = due.remittance_plan;
    if (!plan || plan.credited || (due.complete && !plan.debit_on)) return [];
    const plannedOn = shiftDay(due.due_on, -plan.lead_days);
    const row = {
      occurred_on: plan.debit_on || plannedOn, category: 'Transfer',
      forecast: true, propertyRemittance: true,
    };
    const rows = [];
    if (!plan.funded && !plan.debit_on) rows.push({
      ...row, account_id: plan.origin_id, target_id: plan.intermediary_id,
      cents: plan.euro_cents, kind: 'transfer',
      description: `Transfer for property remittance · installment ${due.installment_number}`,
    });
    if (!plan.debit_on) rows.push({
      ...row, account_id: plan.intermediary_id, cents: plan.euro_cents, kind: 'expense',
      description: `Sending the property remittance · installment ${due.installment_number}`,
    });
    rows.push({
      ...row, account_id: due.account_id, kind: 'income',
      cents: Math.round((plan.debit_cents ?? plan.euro_cents) * plan.reference_rate),
      description: `Estimated credit from the property remittance · installment ${due.installment_number}`,
    });
    return rows;
  });
}

export function recognizedMovements(realized, cards) {
  return [...realized.filter((row) => row.kind !== 'transfer' && !row.remittance_id && !cards.settled.has(row.id)),
    ...cards.spending];
}

export function plannedCategoryRows(planned, cards, today, range) {
  return [...planned, ...cards.plannedSpending].filter((row) => !row.cardBill && !row.propertyRemittance && !row.remittance_id && row.kind !== 'transfer')
    .map((row) => ({
      ...row, occurred_on: row.occurred_on < today ? today : row.occurred_on,
    })).filter((row) => inRange(row.occurred_on, range));
}

function creditorHistory(statements, range) {
  const snapshots = [...statements].sort((a, b) => b.as_of.localeCompare(a.as_of) || b.id - a.id);
  const installments = new Map();
  for (const statement of snapshots) {
    for (const payment of statement.payments) {
      const key = JSON.stringify([statement.property_key, statement.contract_on, payment.group, payment.number]);
      if (!installments.has(key)) installments.set(key, { ...payment, property: statement.property_name });
    }
  }
  const rows = [...installments.values()].filter((payment) => payment.paid_on <= range.end)
    .sort((a, b) => b.paid_on.localeCompare(a.paid_on));
  return {
    rows, hasPayments: installments.size > 0,
    monthCents: rows.filter((payment) => inRange(payment.paid_on, range)).reduce((sum, row) => sum + row.paid_cents, 0),
    totalCents: rows.reduce((sum, row) => sum + row.paid_cents, 0),
  };
}

export function monthlyCategoryInsights(data, today, month, currency, statements = [], statementUnavailable = false) {
  const range = monthRange(month);
  const previous = monthRange(shiftDay(range.start, -1).slice(0, 7));
  const open = today.slice(0, 7) === month;
  const future = range.start > today;
  const priorEnd = open ? Math.min(Number(previous.end.slice(-2)), Number(today.slice(-2))) : Number(previous.end.slice(-2));
  previous.end = previous.start.slice(0, 8) + String(priorEnd).padStart(2, '0');
  const cards = cardReport(data.cards, today, range.end);
  const accounts = new Map(data.accounts.filter((account) => account.currency === currency).map((account) => [account.id, account.name]));
  const realized = recognizedMovements(data.movements.filter((row) => row.occurred_on <= today), cards);
  const planned = future || open ? plannedCategoryRows([
    ...data.movements.filter((row) => row.occurred_on > today && !cards.settled.has(row.id)),
    ...recurringForecasts(data.forecast ?? [], range.end),
    ...creditForecasts(data.credit_plans ?? []),
    ...propertyForecasts(data.property_due ?? [], data.automatic_categories?.property),
  ], cards, today, range) : [];
  const categories = new Map();
  function entry(row) {
    if (!row.category_id || !accounts.has(row.account_id)) return;
    if (!categories.has(row.category_id)) {
      categories.set(row.category_id, { realized: 0, planned: 0, unknown: 0, plannedCount: 0, previous: 0, hasPrevious: false });
    }
    return categories.get(row.category_id);
  }
  for (const row of future ? [] : realized) {
    const current = inRange(row.occurred_on, range);
    const prior = inRange(row.occurred_on, previous);
    const item = (current || prior) && entry(row);
    if (!item) continue;
    if (current) item.realized += Number(row.cents);
    if (prior) {
      item.previous += Number(row.cents);
      item.hasPrevious = true;
    }
  }
  for (const row of planned) {
    const item = entry(row);
    if (!item) continue;
    item.plannedCount++;
    if (row.cents == null) item.unknown++;
    else item.planned += Number(row.cents);
  }
  function details(categoryId) {
    const matches = (row) => row.category_id === categoryId && accounts.has(row.account_id);
    const history = realized.filter(matches);
    const withAccount = (row) => ({ ...row, account_name: accounts.get(row.account_id) });
    const actual = history.filter((row) => inRange(row.occurred_on, range)).map(withAccount);
    const forecast = planned.filter(matches).map(withAccount);
    const months = [];
    const totals = new Map();
    for (const row of history) {
      const key = row.occurred_on.slice(0, 7);
      totals.set(key, (totals.get(key) ?? 0) + Number(row.cents));
    }
    let start = range.start;
    for (let index = 0; index < 6; index++) {
      const key = start.slice(0, 7);
      months.unshift({ month: key, cents: start > today ? null : totals.get(key) ?? 0 });
      start = shiftDay(start, -1).slice(0, 7) + '-01';
    }
    return { actual, forecast, months };
  }
  const property = data.automatic_categories?.property;
  const creditor = creditorHistory(statements, range);
  function statement(id) {
    return id === property && (creditor.hasPayments || statementUnavailable)
      ? { ...creditor, unavailable: statementUnavailable } : undefined;
  }
  return { future, categories, details, statement };
}
