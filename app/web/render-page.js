import { renderPropertyFlows } from './property-flows.js';
import { cardReport } from './cards.js';
import { openCardActionDialog } from './card-dialogs.js';
import { monthlyCategoryInsights, recurringForecasts, creditForecasts, propertyForecasts, propertyRemittanceForecasts, recognizedMovements, plannedCategoryRows } from './category-activity.js';
import { activityCalendar, bindActivityCalendar, monthlyEvolution } from './insights.js';
import { icon } from './icons.js';
import { demoData } from './demo.js';
import { rangeBuckets, inRange, shiftDay, daysBetween, forecastWindow } from './cash-flow-data.js';
import { $, currencies, kinds, dateLabel, html, money, empty, periodOf, total } from './display.js';
import { balances, comparison, categoryKey, renderCategories, renderProperty } from './report-display.js';
import { layoutReports, reporting } from './report-layout.js';

export function renderPage({
  page, pages, today, demoMonth, data, preview, propertyStatements, propertyUnavailable,
  dataRequest, movementRequest, movementPages, movementPage, movementFailed, ready,
  defaultRange, emptyRange, pageRanges, pageCurrencies, showTransfers, searchQuery,
  hideOverviewValues, clearHints, uiLab, renderCards, paginate, pagination, recordActions,
  request, load, saveCard, setPlannedMatches,
}) {
  clearHints();
  const [title, subtitle, visible] = pages[page];
  const report = reporting(page);
  const filter = pageRanges[page] ?? null;
  const range = filter ?? defaultRange;
  const matchesDate = (date) => inRange(date, report ? range : filter);
  const filterCurrency = pageCurrencies[page] || 'all';
  document.body.dataset.page = page;
  $('title').textContent = $('crumb').textContent = title;
  $('subtitle').textContent = subtitle;
  document.querySelectorAll('[data-page]').forEach((link) => {
    if (link.tagName !== 'A') return;
    if (link.dataset.page === page) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  for (const id of ['flow', 'breakdown', 'transactions', 'accounts']) $(id).hidden = !visible.includes(id);
  $('agenda-preview').hidden = page !== 'painel';
  const showCards = page === 'cartoes';
  $('cards-panel').hidden = !showCards;

  $('income-agenda').hidden = page !== 'compromissos';
  const showCredit = page === 'credito';
  $('credit-agenda').hidden = !showCredit;
  $('audit').hidden = page !== 'logs';
  const showCategories = page === 'categorias';
  $('category-catalog').hidden = !showCategories;
  $('finance-filters').hidden = page === 'contas' || showCategories || showCards;
  layoutReports(page);
  $('overview').hidden = page !== 'painel';
  $('overview-grid').hidden = page !== 'painel' && page !== 'analises';
  $('see-all').hidden = page === 'lancamentos';
  $('banner').hidden = !preview;
  document.body.dataset.hideOverviewValues = String(hideOverviewValues);
  uiLab.renderActions(preview, ready, hideOverviewValues, data.accounts, data.cards?.items ?? []);
  const waitingForPage = !preview && !ready && Boolean(dataRequest);
  const loadingLabel = waitingForPage ? 'Loading ' + title : '';
  if ($('loading-announcement').textContent !== loadingLabel) $('loading-announcement').textContent = loadingLabel;
  $('page-skeleton').hidden = !waitingForPage;
  $('page-content').hidden = !preview && !ready;
  $('page-content').setAttribute('aria-busy', String(waitingForPage));
  uiLab.renderPageSkeleton(waitingForPage ? page : undefined);

  const dataset = preview ? demoData(demoMonth, today) : data;
  const assetStatements = preview ? dataset.property_statements ?? [] : propertyStatements;
  const options = [...new Set(dataset.accounts.map((account) => account.currency))];
  const currency = options.includes(filterCurrency) ? filterCurrency : options[0] || 'EUR';
  uiLab.renderCategories(showCategories, preview, request, today.slice(0, 7), currency,
    (ready || preview) ? (month, code) => monthlyCategoryInsights(
      dataset, today, month, code, assetStatements, preview ? false : propertyUnavailable,
    ) : undefined,
    () => void load(), !preview && !ready && !dataRequest);
  const showAll = filterCurrency === 'all' || page === 'contas';
  uiLab.renderFilters(page, report ? range : filter, report ? defaultRange : emptyRange,
    filterCurrency, ['logs', 'patrimonio', 'painel'].includes(page) ? [] : options, showTransfers);
  if (!ready && !preview) return;
  if (showCredit) uiLab.renderCredit({
    accounts: preview || ready ? dataset.accounts : [], cards: preview || ready ? dataset.cards?.items ?? [] : [],
    plans: (preview || ready ? dataset.credit_plans || [] : [])
      .filter((plan) => filterCurrency === 'all' || plan.currency === filterCurrency)
      .map((plan) => ({ ...plan, visibleInstallments: plan.installments.filter((row) => matchesDate(row.due_on)) }))
      .filter((plan) => plan.visibleInstallments.length), today, preview, onSaved: () => void load('Credit updated.'),
  });
  renderProperty(page, { propertyStatements: assetStatements, propertyDue: dataset.property_due, pageRanges, defaultRange, preview,
    propertyUnavailable, paginate, uiLab, recordActions, ready });
  renderPropertyFlows({ page, data: dataset, propertyStatements: assetStatements, preview, ready, today, filter, currency: filterCurrency, paginate });
  if (showCards) {
    renderCards(dataset.cards?.items ?? [], dataset.accounts,
      cardReport(dataset.cards, today, shiftDay(today, 186)), today, preview);
    return;
  }
  if (!report && !['lancamentos', 'contas', 'compromissos'].includes(page)) return;
  const month = range.end.slice(0, 7);
  const accounts = dataset.accounts.filter((account) => showAll || account.currency === currency);
  const names = new Map(accounts.map((account) => [account.id, account.name]));
  const accountCurrencies = new Map(accounts.map((account) => [account.id, account.currency]));
  const cardData = cardReport(dataset.cards, today,
    range.end > shiftDay(today, 186) ? range.end : shiftDay(today, 186));
  const statementEvents = cardData.forecast.map((item) => ({
    ...item, next_on: item.occurred_on, expected_cents: item.cents, name: item.description,
    direction: 'expense', account_name: names.get(item.account_id), cardBill: true,
    id: 'fatura:' + item.card_id + ':' + item.cycle, frequency: 'once',
  }));
  const creditEvents = creditForecasts(dataset.credit_plans || []).map((item) => ({
    ...item, id: `credit:${item.account_id}:${item.occurred_on}:${item.description}`,
    next_on: item.occurred_on, expected_cents: item.cents, name: item.description,
    frequency: 'once', direction: 'expense', account_name: names.get(item.account_id),
    currency: accountCurrencies.get(item.account_id),
  }));
  const agendaRows = preview ? [...(dataset.forecast || []), ...statementEvents, ...creditEvents]
    : ready ? [...(data.forecast || []), ...statementEvents]
    .sort((a, b) => a.next_on.localeCompare(b.next_on)) : undefined;
  uiLab.renderAgendaPreview(page === 'painel', agendaRows, preview, !preview && !ready && !dataRequest, dataset.accounts,
    (row, trigger) => {
      const index = cardData.bills.findIndex((bill) => bill.card_id === row.card_id && bill.cycle === row.cycle);
      if (index === -1) return;
      openCardActionDialog({
        cardAction: 'pay', id: String(index),
        state: { cards: data.cards.items, accounts: data.accounts, report: cardData, today },
        openDialog: (props) => uiLab.openRecordDialog({ ...props, close: () => trigger.focus() }),
        save: saveCard,
      });
    });
  uiLab.renderAgenda(page === 'compromissos', dataset.accounts, agendaRows, preview, filter, filterCurrency, !preview && !ready && !dataRequest);
  if (page === 'compromissos') return;
  const movements = dataset.movements.filter((row) => names.has(row.account_id));
  const realized = preview ? movements : movements.filter((row) => row.occurred_on <= today);
  const rows = realized.filter((row) => !row.remittance_id && matchesDate(row.occurred_on));
  const scheduled = preview ? [] : movements.filter((row) => row.occurred_on > today);
  const forecasts = preview ? [] : recurringForecasts(
    (dataset.forecast || []).filter((item) => names.has(item.account_id)), report || filter ? range.end : undefined);
  const credit = preview ? [] : creditForecasts((dataset.credit_plans || []).filter((plan) => names.has(plan.account_id)));
  const property = preview ? [] : propertyForecasts(
    (dataset.property_due || []).filter((item) => names.has(item.account_id)), dataset.automatic_categories?.property);
  const remittances = preview ? [] : propertyRemittanceForecasts(dataset.property_due ?? [])
    .filter((row) => names.has(row.account_id));
  const planned = [...property, ...remittances, ...scheduled, ...forecasts, ...credit, ...cardData.forecast.filter((row) => names.has(row.account_id))];
  const projected = planned.filter((row) => !row.cardBill || row.occurred_on >= today);
  const spending = recognizedMovements(realized, cardData).filter((row) => names.has(row.account_id));
  const future = report && range.start >= today && range.end > today;
  const historical = range.end < today;
  const projectedRows = projected.map((row) => ({
    ...row, occurred_on: row.forecast && row.occurred_on < today ? today : row.occurred_on,
  }));
  const reportRows = historical ? rows : [...rows, ...projectedRows.filter((row) => inRange(row.occurred_on, range))];
  $('overview-title').textContent = future ? 'Period forecast' : 'Period summary';
  $('activity-description').textContent = future ? 'Expected transactions for the period'
    : historical ? 'Actual transactions for the period' : 'Actual and expected transactions';
  $('breakdown-description').textContent = 'Share of actual spending by category and currency';
  const balance = balances(accounts, realized, page === 'contas' ? today : range.end);
  const priorEnd = shiftDay(range.start, -1);
  const priorRange = { start: shiftDay(priorEnd, -daysBetween(range.start, range.end)), end: priorEnd };
  const priorBalance = balances(accounts, realized, priorEnd);
  const groups = (showAll && options.length ? options : [currency]).map((code) => {
    const groupAccounts = accounts.filter((account) => account.currency === code);
    const groupMovements = realized.filter((row) => !row.remittance_id && accountCurrencies.get(row.account_id) === code);
    const current = groupMovements.filter((row) => inRange(row.occurred_on, range));
    const prior = groupMovements.filter((row) => inRange(row.occurred_on, priorRange));
    const window = forecastWindow(projected.filter((row) => accountCurrencies.get(row.account_id) === code), range, today);
    const sumBalances = (values) => groupAccounts.reduce((sum, account) => sum + values.get(account.id), 0);
    const opening = sumBalances(priorBalance) + window.carry;
    const closing = sumBalances(balance) + window.carry + window.income - window.expense + window.remittances;
    const chartRows = reportRows.filter((row) => accountCurrencies.get(row.account_id) === code && row.cents != null && !row.propertyRemittance);
    return {
      currency: code, current: chartRows,
      projection: { ...window, currency: code, opening, closing,
        entries: [...forecastWindow([...current, ...realized.filter((row) => row.remittance_id
          && accountCurrencies.get(row.account_id) === code && inRange(row.occurred_on, range))], range, today).entries, ...window.entries] },
      metrics: [
        { name: 'wallet', title: future ? 'Projected balance' : 'Consolidated balance',
          amount: future ? closing : sumBalances(balance),
          label: future ? 'At period end' : 'Actual balance at period end',
          detail: !future && !historical ? ['Projected', closing] : null,
          previous: sumBalances(priorBalance) },
        { name: 'income', title: 'Income', amount: total(current, 'income') + (future ? window.income : 0),
          label: future ? (current.some((row) => row.kind === 'income') ? 'Estimated total' : 'Expected income') : 'Received', detail: !future && !historical ? ['Expected income', window.income] : null,
          previous: total(prior, 'income') },
        { name: 'expense', title: 'Expenses', amount: total(current, 'expense') + (future ? window.expense : 0),
          label: future ? (current.some((row) => row.kind === 'expense') ? 'Estimated total' : 'Due to pay') : 'Paid', detail: !future && !historical ? ['Due to pay', window.expense] : null,
          previous: total(prior, 'expense') },
      ].map(({ amount, detail, previous, ...metric }) => ({
        ...metric, value: ready || preview ? money(amount, code) : '—',
        detail: detail && (ready || preview) ? { label: detail[0], value: money(detail[1], code) } : undefined,
        trend: historical && prior.length ? comparison(amount, previous) : undefined,
      })),
    };
  });
  uiLab.renderMetrics(groups);
  if (page === 'painel') {
    const projections = groups.map((group) => group.projection);
    const assetSeries = options.flatMap((code) => {
      const reserve = accounts.filter((item) => item.currency === code && item.is_reserve);
      if (!reserve.length) return [];
      const ids = new Set(reserve.map((item) => item.id));
      const signed = (row) => {
        if (row.cents == null) return null;
        if (row.kind === 'transfer') return (Number(ids.has(row.target_id)) - Number(ids.has(row.account_id))) * Number(row.cents);
        return !ids.has(row.account_id) ? 0 : row.cents == null ? null : Number(row.cents) * (row.kind === 'income' ? 1 : -1);
      };
      const changes = [...realized, ...projectedRows].filter((row) => row.occurred_on <= range.end)
        .filter((row) => ids.has(row.account_id) || ids.has(row.target_id))
        .map((row) => ({ date: row.occurred_on, cents: signed(row) }));
      const opening = reserve.reduce((sum, item) => sum + Number(item.opening_cents), 0)
        + changes.filter((entry) => entry.date < range.start).reduce((sum, entry) => sum + (entry.cents || 0), 0);
      return [{ currency: code, label: 'Reserves · ' + code, opening,
        entries: changes.filter((entry) => entry.date >= range.start), unknown: changes.filter((entry) => entry.cents == null).length }];
    });
    const property = preview ? undefined : assetStatements[0];
    if (property) {
      const payments = property.payments.filter((item) => item.paid_on <= range.end);
      assetSeries.push({
        currency: property.currency, label: 'Total paid on property · ' + property.currency,
        opening: payments.filter((item) => item.paid_on < range.start).reduce((sum, item) => sum + item.paid_cents, 0),
        entries: payments.filter((item) => item.paid_on >= range.start).map((item) => ({ date: item.paid_on, cents: item.paid_cents })),
      });
    }
    uiLab.renderAssets({ today: range.start, end: range.end, historical, series: assetSeries });
    $('forecast-summary').parentElement.hidden = historical;
    $('forecast-summary').innerHTML = (ready || preview) ? projections.map((item) => `
      <section class="forecast-summary-row" aria-label="Forecast in ${html(item.currency)}">
        <h3>${html(item.currency)}</h3>
        <dl><div><dt>Expected income</dt><dd>${money(item.income, item.currency)}</dd></div>
          <div><dt>Due to pay</dt><dd>${money(item.expense, item.currency)}</dd></div>
          <div><dt>Projected balance</dt><dd>${money(item.closing, item.currency)}</dd></div></dl>
        ${item.remittances ? `<dl><div><dt>${item.remittances < 0 ? 'Remittances to send' : 'Estimated remittance credits'}</dt>
          <dd>${money(Math.abs(item.remittances), item.currency)}</dd></div></dl>` : ''}
        ${item.unknown ? '<p>There are forecasts without a defined value.</p>' : ''}
      </section>`).join('') : '';
    uiLab.renderForecast({ today: range.start, end: range.end, series: projections, historical });
  }
  uiLab.renderCashFlow({
    incomeLabel: historical ? 'Income received' : future ? 'Estimated income' : 'Actual and expected income',
    series: groups.map((group) => ({
      currency: group.currency, buckets: rangeBuckets(group.current, range),
    })),
  });
  if (page === 'painel' || page === 'analises') {
    const labelCategory = (row) => ({ ...row, category_name: dataset.category_names?.[row.category_id] ?? row.category });
    const expenses = new Map();
    for (const row of spending.filter((entry) => periodOf(entry) === month && entry.kind === 'expense')) {
      const currency = accountCurrencies.get(row.account_id);
      const key = currency + ':' + (row.category_id ? 'id:' + row.category_id : categoryKey(row.category));
      expenses.set(key, (expenses.get(key) || 0) + Number(row.cents));
    }
    const items = preview ? [] : [...(data.budgets || []), ...uiLab.effectiveBudgets(data.budget_rules || [], month)]
      .filter((item) => item.month === month + '-01' && (showAll || item.currency === currency))
      .map(labelCategory).map((item) => ({
        ...item, spent: expenses.get(item.currency + ':' + (item.category_id ? 'id:' + item.category_id : item.category_key)) || 0,
      }));
    const pendingRows = historical ? [] : plannedCategoryRows(
      projected.filter((row) => row.forecast || !cardData.settled.has(row.id)), cardData, today, range);
    $('categories').innerHTML = groups.map(({ currency: code }) => {
      const belongs = (row) => accountCurrencies.get(row.account_id) === code;
      const content = renderCategories(spending.filter((row) => belongs(row) && matchesDate(row.occurred_on)).map(labelCategory),
        pendingRows.filter((row) => belongs(row) && !row.cardBill).map(labelCategory),
        dataset.expense_categories ?? [], code);
      return content && `${groups.length > 1 ? `<h3 class="currency-section-label">${html(code)}</h3>` : ''}${content}`;
    }).join('') || empty('No expense category available.');
    uiLab.renderBudgets({
      items, month, initialCurrency: currency, currentMonth: today.slice(0, 7),
      request: !preview && ready ? request : undefined,
      onSaved: () => void load('Budget updated.'),
    });
    const activity = $('activity-content');
    activity.innerHTML = activityCalendar(reportRows.filter((row) => !row.propertyRemittance), range);
    bindActivityCalendar(activity);
    $('evolution-content').innerHTML = monthlyEvolution(groups, range, money);
  }
  const query = searchQuery.trim().toLocaleLowerCase('pt-BR');
  const listRows = [...rows, ...realized.filter((row) => row.remittance_id && matchesDate(row.occurred_on)), ...cardData.spending.filter((row) => matchesDate(row.occurred_on)).map((row) => ({ ...row, forecast: true, cardBill: true })), ...planned.filter((row) => matchesDate(row.occurred_on)).map((row) => ({ ...row, planned: true }))]
    .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on));
  const matches = listRows.filter((row) => showTransfers || (row.kind !== 'transfer' && !row.remittance_id && !row.propertyRemittance)).filter((row) =>
    [row.description, row.category, names.get(row.account_id), names.get(row.target_id)]
      .some((value) => value?.toLocaleLowerCase('pt-BR').includes(query)));
  const remote = page === 'lancamentos' && !preview;
  if (remote) setPlannedMatches(matches.filter((row) => row.forecast));
  const result = movementPages[movementPage];
  const waitingForMovements = remote && !result && !movementFailed;
  $('movement-skeleton').hidden = !waitingForMovements;
  $('movement-list').hidden = waitingForMovements;
  $('transactions').setAttribute('aria-busy', String(waitingForMovements));
  uiLab.renderMovementSkeleton(waitingForMovements);
  const local = preview && page === 'lancamentos' ? paginate(matches, 'demo', 'Transaction pages') : null;
  const shown = remote ? result?.items || [] : local?.items || matches.slice(0, 5);
  $('transaction-count').textContent = remote ? (result ? `${shown.length} on this page` : '') : `${matches.length} in this period`;
  $('movement-list').innerHTML = shown.map((row, index) => {
    const route = row.kind === 'transfer' ? `${names.get(row.account_id)} → ${names.get(row.target_id)}` : names.get(row.account_id);
    const sign = { income: '+', expense: '−', transfer: '' }[row.kind];
    const date = row.occurred_on.slice(5).split('-').reverse().join('/');
    const forecastLink = row.cardBill ? ['cartoes', 'Credit cards'] : row.credit ? ['credito', 'Credit and installments'] : ['compromissos', 'Financial calendar'];
    const dayHeading = page === 'lancamentos' && shown[index - 1]?.occurred_on !== row.occurred_on
      ? `<h3 class="list-date"><time datetime="${row.occurred_on}">${dateLabel(row.occurred_on)}</time></h3>` : '';
    return `${dayHeading}<div class="row ${row.kind}"><span class="row-icon" tabindex="0" aria-label="${kinds[row.kind]}" data-hint="${kinds[row.kind]}">${icon(row.kind)}</span>
      <div><strong>${html(row.description)}</strong><small>${date} · ${html(row.remittance_id ? 'Remittance' : row.category)} · ${html(route)}${row.planned ? ' · Planned' : ''}${page === 'lancamentos' && !row.forecast ? ' · #' + row.id : ''}</small></div>
      <div class="record-end"><strong class="amount"><span>${row.cents == null ? 'A definir' : sign + money(row.cents, accountCurrencies.get(row.account_id))}</span></strong>
        ${page === 'lancamentos' ? (row.forecast ? `<a href="#${forecastLink[0]}" class="record-link" aria-label="Open ${forecastLink[1]}" data-hint="Open ${forecastLink[1]}">${icon('calendar')}</a>` : row.remittance_id ? '<a href="#contas">View remittance ↗</a>' : recordActions('movements', row.id, row.description)) : ''}</div></div>`;
  }).join('') || empty(remote && movementFailed && !result ? 'Could not load entries.'
    : query ? 'No entry matches the search.' : 'No entry found.');
  $('movement-list').insertAdjacentHTML('beforeend', remote
    ? pagination('Transaction pages', movementPage, result?.hasNext && !movementRequest, 'movements')
    : local?.controls || '');
  if (remote && movementFailed) $('movement-list').insertAdjacentHTML('beforeend', '<button type="button" data-retry-movements>Tentar novamente</button>');
  const accountPage = paginate(accounts, 'accounts', 'Account pages');
  function availability(account) {
    if (preview || page !== 'contas' || account.currency !== 'BRL' || account.balance_cents == null) return '';
    const pending = (dataset.property_due || []).filter((due) => due.account_id === account.id);
    if (!pending.length) return '';
    const reserved = pending.filter((row) => !row.complete).reduce((sum, row) => sum + Number(row.reserved_cents), 0);
    const available = Number(account.balance_cents) - reserved;
    return `<small>Reserved for property · ${money(reserved, account.currency)}</small>
      <small>${available < 0 ? 'Shortfall to cover reserve' : 'Available after reserves'} · ${money(Math.abs(available), account.currency)}</small>`;
  }
  $('account-list').innerHTML = accountPage.items.map((account) =>
    `<div class="row"><span class="row-icon">${icon('wallet')}</span><div><strong>${html(account.name)}</strong>
    <small>${account.currency}${account.is_reserve ? ' · Reserve' : ''}</small>${availability(account)}</div><div class="record-end"><strong class="amount"><span>${money(!preview && page === 'contas' && account.balance_cents != null ? account.balance_cents : balance.get(account.id), account.currency)}</span></strong>
    ${page === 'contas' && !preview ? '<small>Account balance</small>' : ''}
    ${page === 'contas' ? recordActions('accounts', account.id, account.name) : ''}</div></div>`
  ).join('') + accountPage.controls || empty('Add an account using the + button.');
}
