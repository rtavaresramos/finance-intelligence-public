import { $, empty, html, money, total } from './display.js';
import { icon } from './icons.js';
import { inRange } from './cash-flow-data.js';

export function balances(accounts, movements, end) {
  const result = new Map(accounts.map((a) => [a.id, Number(a.opening_cents)]));
  for (const row of movements) {
    if (row.occurred_on > end) continue;
    const amount = Number(row.cents);
    result.set(row.account_id, result.get(row.account_id) + (row.kind === 'income' ? amount : -amount));
    if (row.kind === 'transfer') result.set(row.target_id, result.get(row.target_id) + amount);
  }
  return result;
}

export function comparison(value, prior) {
  if (prior === 0) return undefined;
  const change = (value - prior) / Math.abs(prior);
  return {
    value: new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(change),
    direction: change === 0 ? 'neutral' : change > 0 ? 'up' : 'down',
    label: 'vs. previous period',
  };
}

export const categoryKey = (name) => name.normalize('NFC').toLowerCase();

export function renderCategories(paidRows, plannedRows, catalog, currency) {
  const categories = new Map();
  const entryFor = (row) => {
    const name = row.category_name ?? row.category;
    const key = row.category_id ? `id:${row.category_id}` : categoryKey(name);
    if (!categories.has(key)) categories.set(key, { name, paid: 0, planned: 0, unknown: 0 });
    return categories.get(key);
  };
  for (const { id, name } of catalog) entryFor({ category_id: id, category: name });
  for (const row of paidRows) {
    if (row.kind === 'expense') entryFor(row).paid += Number(row.cents);
  }
  for (const row of plannedRows) {
    if (row.kind !== 'expense') continue;
    const entry = entryFor(row);
    if (row.cents == null) entry.unknown++;
    else entry.planned += Number(row.cents);
  }
  const ordered = [...categories.values()].sort((a, b) => b.paid - a.paid || b.planned - a.planned || a.name.localeCompare(b.name, 'pt-BR'));
  if (!ordered.length) return '';
  const sum = total(paidRows, 'expense');
  const positive = ordered.reduce((sum, row) => sum + Math.max(0, row.paid), 0);
  const share = (paid) => positive ? Math.max(0, paid) / positive : 0;
  const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 });
  const swatches = [
    'var(--primary)',
    'oklch(0.76 0.12 220)',
    'oklch(0.75 0.15 293)',
    'oklch(0.82 0.13 85)',
    'oklch(0.76 0.13 355)',
    'oklch(0.82 0.15 130)',
    'oklch(0.75 0.13 49)',
  ];
  let cursor = 0;
  const slices = ordered.flatMap(({ paid }, index) => {
    if (paid <= 0) return [];
    const start = cursor;
    cursor += share(paid) * 100;
    return [`${swatches[index % swatches.length]} ${start}% ${cursor}%`];
  });
  return `<div class="allocation-visual">
      <div class="allocation-donut" style="background:${slices.length ? `conic-gradient(${slices.join(',')})` : 'var(--secondary)'}" aria-hidden="true"></div>
      <div><span>Total spent in this period</span><strong>${money(sum, currency)}</strong></div>
    </div>
    <ol class="allocation-ranking">${ordered.map(({ name, paid, planned, unknown }, index) => {
      const pending = [planned ? `${money(planned, currency)} planned` : '', unknown ? 'Forecast with value to be defined' : ''].filter(Boolean).join(' · ');
      return `<li class="allocation-item" style="--allocation-color:${swatches[index % swatches.length]}">
        <div class="allocation-row"><span><i aria-hidden="true"></i>${html(name)}</span>
          <strong>${money(paid, currency)}</strong><span aria-label="${percent.format(share(paid))} dos gastos">${percent.format(share(paid))}</span></div>
        ${pending ? `<small class="budget-caption">${pending}</small>` : ''}
      </li>`;
    }).join('')}</ol>`;
}

export function renderProperty(page, { propertyStatements, propertyDue = [], pageRanges, defaultRange, preview,
  propertyUnavailable, paginate, uiLab, recordActions, ready }) {
  const details = page === 'patrimonio';
  const statement = page === 'painel'
    ? (propertyStatements.find((item) => item.as_of <= (pageRanges.painel ?? defaultRange).end))
    : propertyStatements[0];
  const card = $('property-card');
  const assets = $('asset-evolution');
  if (details && card.parentElement === assets) $('visual-insights').before(card);
  if (page === 'painel' && card.parentElement !== assets) assets.append(card);
  card.hidden = !details && (page !== 'painel' || preview || !statement);
  card.classList.toggle('panel', details);
  card.classList.toggle('dashboard-widget', details);
  $('property-title').textContent = details ? 'Assets' : 'Property progress';
  $('property-details-link').hidden = details;
  $('property-progress').hidden = !statement;
  $('property-tabs').hidden = !details || !statement;
  $('property-subtitle').textContent = 'Property in acquisition';
  if (!statement) {
    $('property-content').innerHTML = empty(propertyUnavailable ? 'Could not query assets.' : 'No property statement registered.');
    return;
  }
  const { property_name, as_of, contract_on, currency, payments } = statement;
  const installmentKey = (group, number) => `${group}/${number}`;
  const statementKeys = new Set(payments.map((row) => installmentKey(row.group, row.number)));
  const cutoff = details ? null : (pageRanges.painel ?? defaultRange).end;
  const localPayments = propertyDue.filter((row) =>
    row.complete && row.paid_on && row.contract_on === contract_on &&
    row.property_key === property_name.trim().toLowerCase() &&
    (!cutoff || row.paid_on <= cutoff) &&
    !statementKeys.has(installmentKey(row.installment_group, row.installment_number))
  ).map((row) => ({
    group: row.installment_group, number: row.installment_number, paid_on: row.paid_on,
    due_on: row.due_on, paid_cents: row.paid_cents, local: true,
  }));
  const history = [...payments, ...localPayments].sort((a, b) => b.paid_on.localeCompare(a.paid_on));
  const { items: shownPayments, controls: paymentPagination } = paginate(
    history.filter((row) => inRange(row.paid_on, pageRanges.patrimonio)), 'payments', 'Property history pages', 5,
  );
  const date = (value) => value.split('-').reverse().join('/');
  const paid = payments.reduce((sum, row) => sum + row.paid_cents, 0);
  const installments = payments.length + statement.outstanding_installments;
  const remaining = Math.max(0, statement.outstanding_installments - localPayments.length);
  const count = installments - remaining;
  const percent = new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 });
  const progress = installments ? percent.format(count / installments) : '0%';
  const metrics = [
    ['Total paid in statement', paid],
    ['Outstanding balance in statement', statement.outstanding_cents],
    ['Contracted amount', statement.contract_cents],
  ];
  function paymentActions(row) {
    if (!ready) return '';
    const id = `${statement.id}/payments/${row.group}/${row.number}`;
    const action = (operation, label) => `<button type="button" data-record="property-statements"
      data-id="${id}" data-operation="${operation}">${label}</button>`;
    return `<div class="record-actions">${row.movement_id
      ? action('unlink', 'Unlink')
      : (row.scheduled_paid_cents ? '' : action('link', 'Link payment') + action('create-payment', 'Register debit'))}${action('components', 'Composition')}</div>`;
  }
  $('property-subtitle').textContent = `${property_name} · Position on ${date(as_of)}`;
  uiLab.renderPropertyProgress({ count, total: installments, percentage: progress });
  $('property-content').innerHTML = `<dl class="property-metrics">${metrics.map(([label, value]) =>
      `<div><dt>${label}</dt><dd class="property-value"><strong>${money(value, currency)}</strong></dd></div>`).join('')}</dl>
    ${details ? `${recordActions('property-statements', statement.id, property_name)}
      <p class="property-note">Contract of ${date(contract_on)} · ${remaining} open installments.</p>
      <p class="property-note">${statement.value_cents == null ? 'Market value and net share to be determined.'
        : `Market value on ${date(statement.valued_on)} · ${money(statement.value_cents, currency)} · <a href="#contas">View estimate in Accounts ↗</a>`}</p>
      ` : ''}`;
  if (details) $('property-history-tabpanel').innerHTML = shownPayments.map((row, index) => `${shownPayments[index - 1]?.paid_on !== row.paid_on
        ? `<h3 class="list-date"><time datetime="${row.paid_on}">${date(row.paid_on)}</time></h3>` : ''}
      <div class="row"><span class="row-icon">${icon('wallet')}</span>
        <div><strong>${row.group === 1 ? 'Signal' : `Installment ${row.number}`}</strong>
        <small>${row.local ? 'Payment on' : 'Settlement on'} ${date(row.paid_on)} · Due on ${date(row.due_on)}</small>
        <small>${row.local ? 'Registered by schedule' : row.movement_id
          ? `Reconciled with #${row.movement_id} · ${html(row.movement_account)} · ${date(row.movement_on)} · ${money(row.movement_cents, currency)}`
          : row.scheduled_paid_cents ? `Registered by schedule · ${money(row.scheduled_paid_cents, currency)}`
            : 'Awaiting link with bank debit'}</small>
        ${row.principal_cents != null && Number(row.principal_cents) + Number(row.interest_cents) + Number(row.charges_cents) === Number(row.paid_cents)
          ? `<small>Principal ${money(row.principal_cents, currency)} · Interest ${money(row.interest_cents, currency)} · Charges ${money(row.charges_cents, currency)}</small>` : ''}</div>
        <div class="record-end"><strong class="amount">${money(row.paid_cents, currency)}</strong>
        ${row.local ? '' : paymentActions(row) + recordActions('property-statements', `${statement.id}/payments/${row.group}/${row.number}`, row.group === 1 ? 'Signal' : `Installment ${row.number}`)}</div></div>`).join('') + paymentPagination || empty('No payment in the selected period.');
}
