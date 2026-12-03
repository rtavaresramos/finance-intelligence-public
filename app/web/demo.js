const dayMs = 86_400_000;
const iso = (date) => date.toISOString().slice(0, 10);
const shiftDay = (day, offset) => iso(new Date(Date.parse(day) + offset * dayMs));
const shiftMonth = (month, offset) => {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + offset, 1)).toISOString().slice(0, 7);
};
const dateInMonth = (month, day) => {
  const [year, number] = month.split('-').map(Number);
  const last = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return `${month}-${String(Math.min(day, last)).padStart(2, '0')}`;
};
const todayISO = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());

const categories = [
  { id: 101, kind: 'expense', name: 'Housing', archived_at: null, cover_status: 'unavailable', cover_version: 0 },
  { id: 102, kind: 'expense', name: 'Groceries', archived_at: null, cover_status: 'unavailable', cover_version: 0 },
  { id: 103, kind: 'expense', name: 'Transport', archived_at: null, cover_status: 'unavailable', cover_version: 0 },
  { id: 104, kind: 'expense', name: 'Utilities', archived_at: null, cover_status: 'unavailable', cover_version: 0 },
  { id: 105, kind: 'expense', name: 'Dining out', archived_at: null, cover_status: 'unavailable', cover_version: 0 },
  { id: 106, kind: 'expense', name: 'Shopping', archived_at: null, cover_status: 'unavailable', cover_version: 0 },
  { id: 107, kind: 'expense', name: 'Health and fitness', archived_at: null, cover_status: 'unavailable', cover_version: 0 },
  { id: 108, kind: 'expense', name: 'Assets', archived_at: null, cover_status: 'unavailable', cover_version: 0 },
  { id: 201, kind: 'income', name: 'Employment', archived_at: null, cover_status: 'unavailable', cover_version: 0 },
  { id: 202, kind: 'income', name: 'Freelance', archived_at: null, cover_status: 'unavailable', cover_version: 0 },
  { id: 203, kind: 'income', name: 'Other income', archived_at: null, cover_status: 'unavailable', cover_version: 0 },
];

const budgetState = (month) => ({
  rules: [
    { id: 301, category_id: 101, category: 'Housing', category_key: 'housing', month: '2020-01-01', currency: 'EUR', limit_cents: 120000, source: 'recurring' },
    { id: 302, category_id: 102, category: 'Groceries', category_key: 'groceries', month: '2020-01-01', currency: 'EUR', limit_cents: 45000, source: 'recurring' },
    { id: 303, category_id: 105, category: 'Dining out', category_key: 'dining out', month: `${month}-01`, currency: 'EUR', limit_cents: 18000, source: 'one_off' },
    { id: 304, category_id: 106, category: 'Shopping', category_key: 'shopping', month: '2020-01-01', currency: 'EUR', limit_cents: 25000, source: 'recurring' },
    { id: 305, category_id: 102, category: 'Groceries', category_key: 'groceries', month: '2020-01-01', currency: 'BRL', limit_cents: 90000, source: 'recurring' },
  ],
  conflicts: [],
});

function cardCycle(card, cycleMonth) {
  const closes_on = dateInMonth(cycleMonth, card.close_day);
  const dueMonth = card.due_day <= card.close_day ? shiftMonth(cycleMonth, 1) : cycleMonth;
  return {
    cycle: `${cycleMonth}-01`,
    closes_on,
    due_on: dateInMonth(dueMonth, card.due_day),
  };
}

function makeStatements(cards, month, today, addMovement) {
  const statements = [];
  const charges = [];
  const payments = [];
  let chargeId = 1;
  for (const card of cards.items) {
    const previousCycle = shiftMonth(month, -1);
    const currentCycle = month;
    for (const [index, cycleMonth] of [previousCycle, currentCycle].entries()) {
      const dates = cardCycle(card, cycleMonth);
      const id = card.id * 10 + index;
      const firstCharge = card.currency === 'EUR' ? 4290 : 12900;
      const secondCharge = card.currency === 'EUR' ? 6850 : 38900;
      const chargeDate = dateInMonth(cycleMonth, index ? 8 : 14);
      statements.push({
        id, card_id: card.id, ...dates,
        official_cents: index ? null : firstCharge + secondCharge,
      });
      charges.push({
        id: chargeId++, statement_id: id, description: index ? 'Weekly groceries' : 'Cloud storage plan',
        cents: firstCharge, category: index ? 'Groceries' : 'Utilities',
        category_id: index ? 102 : 104, purchased_on: chargeDate,
      });
      charges.push({
        id: chargeId++, statement_id: id, description: index ? 'Dinner with friends' : 'Department store',
        cents: secondCharge, category: index ? 'Dining out' : 'Shopping',
        category_id: index ? 105 : 106, purchased_on: dateInMonth(cycleMonth, index ? 16 : 21),
      });
      if (!index) {
        const paymentId = 9000 + card.id;
        const paymentCents = Math.round((firstCharge + secondCharge) * 0.6);
        const paidOn = dates.due_on < today ? dates.due_on : dateInMonth(cycleMonth, 26);
        payments.push({ id: 7000 + card.id, statement_id: id, movement_id: paymentId, cents: paymentCents, occurred_on: paidOn });
        addMovement(paidOn, 'expense', `Card statement payment · ${card.name}`, 'Statement settlement', paymentCents,
          card.account_id, null, null, paymentId);
      }
    }
  }
  return { statements, charges, payments };
}

export function demoData(month, today = todayISO()) {
  const accounts = [
    { id: 1, name: 'Everyday account', currency: 'EUR', opening_cents: 365000 },
    { id: 2, name: 'Brazil account', currency: 'BRL', opening_cents: 240000 },
    { id: 3, name: 'Savings account', currency: 'EUR', opening_cents: 145000, is_reserve: true },
  ];
  const cards = {
    items: [
      { id: 71, name: 'Aurora Rewards', account_id: 1, account_name: accounts[0].name, currency: 'EUR', limit_cents: 200000, close_day: 24, due_day: 5, cycle_rules: [] },
      { id: 72, name: 'Nubank Ultravioleta', account_id: 2, account_name: accounts[1].name, currency: 'BRL', limit_cents: 180000, close_day: 12, due_day: 20, cycle_rules: [] },
    ],
  };
  const movements = [];
  const addMovement = (occurred_on, kind, description, category, cents, account_id = 1, target_id = null, category_id = null, id = movements.length + 1) => {
    movements.push({ id, occurred_on, kind, description, category, cents, account_id, target_id, category_id });
  };
  const recentMonths = Array.from({ length: 6 }, (_, index) => shiftMonth(month, index - 5));
  const groceryAmounts = [28800, 31400, 29750, 34200, 31900, 36750];
  const diningAmounts = [8400, 9200, 10750, 9800, 12300, 14600];
  recentMonths.forEach((period, index) => {
    const isCurrent = period === month;
    const actualDay = Math.max(1, Math.min(3, Number(today.slice(-2))));
    addMovement(dateInMonth(period, actualDay), 'income', 'Monthly salary', 'Employment', 325000, 1, null, 201);
    addMovement(dateInMonth(period, Math.min(5, actualDay)), 'expense', 'Apartment rent', 'Housing', 108000, 1, null, 101);
    addMovement(dateInMonth(period, Math.min(8, actualDay)), 'expense', 'Grocery market', 'Groceries', groceryAmounts[index], 1, null, 102);
    addMovement(dateInMonth(period, Math.min(10, actualDay)), 'expense', 'Monthly transit pass', 'Transport', 5800, 1, null, 103);
    addMovement(dateInMonth(period, Math.min(12, actualDay)), 'expense', 'Electricity and internet', 'Utilities', 11200, 1, null, 104);
    if (isCurrent || index > 1) {
      addMovement(dateInMonth(period, Math.min(15, actualDay)), 'expense', 'Lunch and coffee', 'Dining out', diningAmounts[index], 1, null, 105);
    }
    if (period === month) {
      addMovement(dateInMonth(period, Math.min(2, actualDay)), 'income', 'Project milestone', 'Freelance', 47500, 1, null, 202);
      addMovement(dateInMonth(period, Math.min(4, actualDay)), 'income', 'Cashback reward', 'Other income', 3200, 1, null, 203);
      addMovement(dateInMonth(period, Math.min(6, actualDay)), 'expense', 'Pharmacy', 'Health and fitness', 2400, 2, null, 107);
      addMovement(dateInMonth(period, Math.min(7, actualDay)), 'expense', 'Weekend groceries', 'Groceries', 8640, 2, null, 102);
    }
  });

  const statementData = makeStatements(cards, month, today, addMovement);
  const forecast = [
    { id: 401, version: 1, name: 'Monthly salary', frequency: 'monthly', next_on: dateInMonth(shiftMonth(month, 1), 3), scheduled_on: dateInMonth(shiftMonth(month, 1), 3), anchor_on: dateInMonth(shiftMonth(month, 1), 3), account_id: 1, source_id: null, direction: 'income', category: 'Employment', category_id: 201, expected_cents: 325000, base_cents: 325000, account_name: accounts[0].name, currency: 'EUR' },
    { id: 402, version: 1, name: 'Fitness Studio', frequency: 'monthly', next_on: shiftDay(today, 6), scheduled_on: shiftDay(today, 6), anchor_on: shiftDay(today, 6), account_id: 1, source_id: null, direction: 'expense', category: 'Health and fitness', category_id: 107, expected_cents: 3900, base_cents: 3900, account_name: accounts[0].name, currency: 'EUR' },
    { id: 403, version: 1, name: 'Design consultation', frequency: 'once', next_on: shiftDay(today, 9), scheduled_on: shiftDay(today, 9), anchor_on: shiftDay(today, 9), account_id: 1, source_id: null, direction: 'income', category: 'Freelance', category_id: 202, expected_cents: 56000, base_cents: 56000, account_name: accounts[0].name, currency: 'EUR' },
  ];
  const credit_plans = [{
    id: 501, name: 'Laptop installment plan', kind: 'installment', provider: 'Northstar Electronics',
    account_id: 1, account_name: accounts[0].name, currency: 'EUR', category: 'Shopping', category_id: 106,
    total_cents: 150000, cancelled_at: null,
    installments: [1, 2, 3].map((number) => ({
      number, due_on: shiftDay(today, 12 + (number - 1) * 30), cents: 50000, movement_id: null,
    })),
  }];
  const contract_on = '2024-06-15';
  const property_name = 'Example Apartment';
  const property_key = property_name.toLowerCase();
  const property_payments = [
    { group: 1, number: 1, due_on: '2024-07-15', paid_on: '2024-07-15', paid_cents: 3600000,
      movement_id: 8101, movement_on: '2024-07-15', movement_cents: 3600000, movement_account: accounts[1].name,
      principal_cents: 3200000, interest_cents: 300000, charges_cents: 100000 },
    { group: 2, number: 1, due_on: '2024-08-15', paid_on: '2024-08-15', paid_cents: 3600000,
      movement_id: 8102, movement_on: '2024-08-15', movement_cents: 3600000, movement_account: accounts[1].name,
      principal_cents: 3250000, interest_cents: 280000, charges_cents: 70000 },
  ];
  const property_statements = [{
    id: 801, property_name, property_key, currency: 'BRL', contract_on, as_of: today,
    contract_cents: 36000000, outstanding_cents: 28800000, outstanding_installments: 8,
    valued_on: dateInMonth(shiftMonth(month, -1), 15), value_cents: 47500000,
    valuation_source: 'Demo market estimate', share_percent: 100, payments: property_payments,
  }];
  const property_due = [3, 4, 5, 6].map((installment_number, index) => {
    const due_on = shiftDay(today, 12 + index * 30);
    return {
      id: 601 + index, property_key, property_name, contract_on, installment_group: 2,
      installment_number, due_on, expected_cents: 3600000, paid_cents: 0, paid_on: null,
      remaining_cents: 3600000, reserved_cents: index < 2 ? 1500000 : 0,
      estimate_as_of: today, account_id: 2, account_name: accounts[1].name, currency: 'BRL',
      complete: false, due_status: 'Expected',
      remittance_plan: index === 0 ? {
        origin_id: 1, intermediary_id: 3, euro_cents: 65000, debit_cents: null,
        reference_rate: 5.6, reference_on: today, lead_days: 12, debit_on: null,
        credited: false, credit_cents: null, funded: false,
      } : null,
    };
  });
  const audit_events = [
    { id: 1206, occurred_at: `${today}T10:42:00+01:00`, source: 'manual', action: 'property', outcome: 'saved', has_exchange: false, proposal_id: null, record_id: 801, details: null },
    { id: 1205, occurred_at: `${shiftDay(today, -1)}T15:18:00+01:00`, source: 'manual', action: 'credit_payment', outcome: 'confirmed', has_exchange: false, proposal_id: null, record_id: 501, details: null },
    { id: 1204, occurred_at: `${shiftDay(today, -2)}T09:30:00+01:00`, source: 'manual', action: 'card_pay', outcome: 'saved', has_exchange: false, proposal_id: null, record_id: 711, details: null },
    { id: 1203, occurred_at: `${shiftDay(today, -3)}T13:05:00+01:00`, source: 'assistant', action: 'recurring_income', outcome: 'confirmed', has_exchange: false, proposal_id: 'demo-proposal-1203', record_id: 403, details: null },
    { id: 1202, occurred_at: `${shiftDay(today, -5)}T11:24:00+01:00`, source: 'manual', action: 'category', outcome: 'updated', has_exchange: false, proposal_id: null, record_id: 105, details: { before: { name: 'Dining' }, after: { name: 'Dining out' } } },
    { id: 1201, occurred_at: `${shiftDay(today, -7)}T16:50:00+01:00`, source: 'system', action: 'card_create', outcome: 'saved', has_exchange: false, proposal_id: null, record_id: 71, details: null },
  ];
  const category_names = Object.fromEntries(categories.map(({ id, name }) => [id, name]));
  const budget_rules = budgetState(month).rules;
  const expense_categories = categories.filter((item) => item.kind === 'expense')
    .map(({ id, name }) => ({ id, name }));

  movements.sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || b.id - a.id);
  return {
    accounts, movements, categories, category_names, expense_categories, budget_rules,
    budget_state: budgetState(month), forecast, credit_plans,
    cards: { ...cards, statements: statementData.statements, charges: statementData.charges,
      payments: statementData.payments, recurring: [] },
    property_due, property_statements, remittances: [
      { id: 901, reference: 'DEMO-REM-2401', source: 'Demo exchange provider',
        origin: accounts[0].name, destination: accounts[1].name, debit_id: null,
        debit_cents: 65000, debit_on: shiftDay(today, -3), fee_cents: 350,
        fee_on: shiftDay(today, -3), credit_id: 9101, credit_cents: 361300,
        credit_on: shiftDay(today, -2), quoted_rate: 5.56 },
    ], automatic_categories: { property: 108 }, audit_events,
  };
}

export async function demoRequest(path, options = {}) {
  if (options.signal?.aborted) throw new DOMException('Request aborted.', 'AbortError');
  if ((options.method ?? 'GET').toUpperCase() !== 'GET') {
    throw new Error('Demo data is read-only.');
  }
  const endpoint = new URL(path, 'http://demo.local').pathname;
  const demo = demoData(todayISO().slice(0, 7));
  if (endpoint === '/api/category-catalog') return { items: demo.categories };
  if (endpoint === '/api/category-catalog/migration-issues') return { items: [] };
  if (endpoint === '/api/budget-limits') return demo.budget_state;
  throw new Error(`No demo fixture is available for ${endpoint}.`);
}
