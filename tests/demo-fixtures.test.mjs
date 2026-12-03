import test from 'node:test';
import assert from 'node:assert/strict';
import { demoData, demoRequest } from '../app/web/demo.js';
import { cardReport } from '../app/web/cards.js';
import { creditForecasts } from '../app/web/category-activity.js';
import { monthlyCategoryInsights } from '../app/web/category-activity.js';

test('demo contains categorized expense and income fixtures with budget limits', async () => {
  const demo = demoData('2026-12', '2026-12-01');
  const insights = monthlyCategoryInsights(demo, '2026-12-01', '2026-12', 'EUR');
  const housing = demo.categories.find((item) => item.name === 'Housing');
  const salary = demo.categories.find((item) => item.name === 'Employment');

  assert.ok(housing);
  assert.ok(salary);
  assert.ok(demo.categories.some((item) => item.kind === 'income'));
  assert.ok(demo.budget_state.rules.some((rule) => rule.category_id === housing.id));
  assert.ok(insights.categories.get(housing.id).realized > 0);
  assert.ok(insights.categories.get(housing.id).previous > 0);
});

test('demo contains credit cards with statement activity and upcoming calendar events', () => {
  const demo = demoData('2026-12', '2026-12-01');
  const cards = cardReport(demo.cards, '2026-12-01', '2027-06-01');
  const credit = creditForecasts(demo.credit_plans);
  const calendarEvents = [
    ...demo.forecast,
    ...cards.forecast,
    ...credit,
  ];

  assert.equal(demo.cards.items.length, 2);
  assert.ok(cards.bills.length >= 4);
  assert.ok(cards.spending.length > 0);
  assert.ok(cards.forecast.length > 0);
  assert.ok(credit.length > 0);
  assert.ok(calendarEvents.some((item) => item.direction === 'income'));
  assert.ok(calendarEvents.some((item) => item.kind === 'expense'));
  assert.ok(demo.property_statements[0].payments.length > 0);
  assert.ok(demo.property_due.some((item) => !item.complete));
  assert.ok(demo.audit_events.length > 0);
});

test('demo API serves only fixtures and rejects write requests', async () => {
  const catalog = await demoRequest('/api/category-catalog');
  const budgets = await demoRequest('/api/budget-limits');
  const issues = await demoRequest('/api/category-catalog/migration-issues');

  assert.ok(catalog.items.some((item) => item.name === 'Groceries'));
  assert.ok(budgets.rules.length > 0);
  assert.deepEqual(issues.items, []);
  await assert.rejects(() => demoRequest('/api/category-catalog', { method: 'POST' }), /read-only/i);
});
