import { mountPropertyFlows } from './property-flows.js';
import { mountCards } from './cards.js';
import { mountCardProfiles, mountUiLab } from './ui-lab.js';
import { bindInterfaceHints } from './interface-hints.js';
import { icon } from './icons.js';
import { monthRange } from './cash-flow-data.js';
import { demoData, demoRequest } from './demo.js';
import { $ } from './display.js';
import { request } from './api.js';
import { bindReportLayout } from './report-layout.js';
import { renderPage } from './render-page.js';
import { createRecordEditor, recordActions } from './record-actions.js';

const pageSections = {
  painel: ['flow', 'breakdown', 'transactions', 'accounts'],
  lancamentos: ['transactions'],
  contas: ['accounts'],
  analises: ['flow', 'breakdown'],
};
const pages = Object.fromEntries(Array.from(document.querySelectorAll('nav [data-page]'), (link) => [
  link.dataset.page, [link.textContent.trim(), link.dataset.subtitle, pageSections[link.dataset.page] || []],
]));
const todayInBerlin = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
const today = todayInBerlin();
const demoMonth = today.slice(0, 7);
let data = { accounts: [], movements: [] };
let preview = new URLSearchParams(location.search).get('demo') === '1';
let propertyStatements = [];
let propertyUnavailable = false;
let datasetScope;
let dataRequest;
let movementRequest;
let movementPages = [];
let movementPage = 0;
let movementFailed = false;
let plannedMatches = [];
let ready = false;
let previousCurrency;
let beforeDemo;
let activeCurrency = 'EUR';
const emptyRange = { start: '', end: '' };
const pageRanges = {};
const listPages = {};
const pageSize = 25;
const scopeFor = (page) => ({
  painel: 'report', analises: 'report', categorias: 'report', lancamentos: 'movements',
  contas: 'accounts', cartoes: 'cards', compromissos: 'agenda', credito: 'credit', patrimonio: 'property',
})[page] || 'basic';

function pagination(label, page, hasNext, key, totalPages) {
  if (!page && !hasNext) return '';
  return `<nav class="list-pagination" aria-label="${label}">
    <button type="button" data-list-page="${key}" data-step="-1" ${page ? '' : 'disabled'}>Previous</button>
    <span aria-live="polite">Page ${page + 1}${totalPages ? ' of ' + totalPages : ''}</span>
    <button type="button" data-list-page="${key}" data-step="1" ${hasNext ? '' : 'disabled'}>Next</button>
  </nav>`;
}

function paginate(items, key, label, size = pageSize) {
  const total = Math.max(1, Math.ceil(items.length / size));
  const page = listPages[key] = Math.min(listPages[key] || 0, total - 1);
  return {
    items: items.slice(page * size, (page + 1) * size),
    controls: pagination(label, page, page + 1 < total, key, total),
  };
}
const pageCurrencies = {};
let showTransfers = true;
let searchQuery = '';
const visibilityKey = 'financeiro.overview.hide-values';
let hideOverviewValues = localStorage.getItem(visibilityKey) === 'true';

const currentPage = () => Object.hasOwn(pages, location.hash.slice(1)) ? location.hash.slice(1) : 'painel';

const clearHints = bindInterfaceHints($('interface-hint'));

bindReportLayout(currentPage);

function render() {
  const today = todayInBerlin();
  const defaultRange = monthRange(today.slice(0, 7));
  renderPage({
    page: currentPage(), pages, today, demoMonth, data, preview, propertyStatements, propertyUnavailable,
    dataRequest, movementRequest, movementPages, movementPage, movementFailed, ready,
    defaultRange, emptyRange, pageRanges, pageCurrencies, showTransfers, searchQuery,
    hideOverviewValues, clearHints, uiLab, renderCards, paginate, pagination,
    recordActions: (resource, id, label) => recordActions(ready, preview, resource, id, label),
    confirmDelete, changeRecord, request: preview ? demoRequest : request, load, saveCard,
    setPlannedMatches: (matches) => { plannedMatches = matches; },
  });
}

function resetMovementPages() {
  movementRequest?.abort();
  movementRequest = null;
  movementPages = [];
  movementPage = 0;
  movementFailed = false;
  listPages.demo = 0;
}

async function fetchMovementPage(page) {
  if (currentPage() !== 'lancamentos' || preview || !ready || datasetScope !== 'movements') return;
  if (movementPages[page]) {
    movementPage = page;
    render();
    return;
  }
  movementRequest?.abort();
  const controller = new AbortController();
  movementRequest = controller;
  movementFailed = false;
  const previous = movementPages[page - 1];
  let before = previous?.before || '';
  let plannedOffset = previous?.plannedOffset || 0;
  const range = pageRanges.lancamentos;
  const query = new URLSearchParams({
    before, start: range?.start || '', end: range?.end || '',
    currency: pageCurrencies.lancamentos === 'all' ? '' : pageCurrencies.lancamentos || '',
    transfers: showTransfers, search: searchQuery.trim(),
  });
  const planned = plannedMatches;
  render();
  try {
    const { items, has_more } = await request('/api/movements?' + query, { signal: controller.signal });
    if (controller.signal.aborted) return;
    const combined = [];
    let index = 0;
    while (combined.length < pageSize && (index < items.length || plannedOffset < planned.length)) {
      const next = planned[plannedOffset];
      const registered = items[index];
      if (registered && (!next || registered.occurred_on >= next.occurred_on)) {
        combined.push(registered.occurred_on > today ? { ...registered, planned: true } : registered);
        index++;
        before = registered.occurred_on + '/' + registered.id;
      } else {
        combined.push(next);
        plannedOffset++;
      }
    }
    movementPages[page] = { items: combined, before, plannedOffset, hasNext: has_more || index < items.length || plannedOffset < planned.length };
    movementPage = page;
  } catch {
    if (controller.signal.aborted) return;
    movementFailed = true;
  } finally {
    if (!controller.signal.aborted) {
      movementRequest = null;
      render();
    }
  }
}

let searchTimer;
function refreshMovementFilters() {
  resetMovementPages();
  clearTimeout(searchTimer);
  render();
  searchTimer = setTimeout(() => void fetchMovementPage(0), 180);
}

let dailyRequest;
let dailyDate;
async function refreshDaily(force = false) {
  if (!ready || preview || (!force && dailyDate === new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date()))) return;
  dailyRequest?.abort();
  const controller = new AbortController();
  dailyRequest = controller;
  try {
    const due = await request('/api/due-today', { signal: controller.signal });
    if (controller.signal.aborted || preview) return;
    dailyDate = due.date;
    uiLab.renderDaily(due, data.accounts);
  } catch {
    if (!controller.signal.aborted && !preview) uiLab.dailyFailed();
  }
}

window.addEventListener('focus', () => void refreshDaily());

async function load(message = '') {
  if (message) uiLab.notify(message, 'success');
  if (preview) { render(); return; }
  dataRequest?.abort();
  const controller = new AbortController();
  dataRequest = controller;
  const page = currentPage();
  const scope = scopeFor(page);
  resetMovementPages();
  if (scope !== datasetScope) ready = false;
  $('status').textContent = '';
  const needsProperty = ['painel', 'patrimonio', 'contas', 'categorias'].includes(page);
  uiLab.commitFrame(render);
  try {
    const [dataset, property] = await Promise.all([
      request('/api/data?scope=' + scope, { signal: controller.signal }),
      needsProperty ? request('/api/property-statements', { signal: controller.signal }).catch(() => null) : null,
    ]);
    if (controller.signal.aborted) return;
    data = dataset;
    datasetScope = scope;
    ready = true;
    if (needsProperty) {
      propertyStatements = property?.items || [];
      propertyUnavailable = !property;
    }
    $('status').textContent = '';
    void refreshDaily(Boolean(message));
  } catch {
    if (controller.signal.aborted) return;
    ready = false;
    $('status').textContent = 'Database unavailable. Check Docker and reload the page.';
    uiLab.notify('Could not update the data.', 'error');
  } finally {
    if (!controller.signal.aborted) {
      dataRequest = null;
      uiLab.commitFrame(render);
      void fetchMovementPage(0);
    }
  }
}

const { changeRecord, confirmDelete, handleRecordClick, openEditor } = createRecordEditor({
  getState: () => ({ ready, preview, propertyStatements, datasetScope, movementPages, movementPage, data, activeCurrency }),
  getUi: () => uiLab,
  setCurrency: (currency) => { activeCurrency = currency; },
  currentPage, today, request, load, loadAudit, saveCard,
});

document.addEventListener('click', (event) => {
  const paging = event.target.closest('button[data-list-page]');
  if (paging) {
    const key = paging.dataset.listPage;
    const step = Number(paging.dataset.step);
    if (key === 'movements') void fetchMovementPage(movementPage + step);
    else {
      listPages[key] += step;
      render();
    }
    return;
  }
  if (event.target.closest('[data-retry-movements]')) {
    void fetchMovementPage(movementPages.length);
    return;
  }
  handleRecordClick(event);
});

document.querySelectorAll('[data-icon]').forEach((element) => {
  element.innerHTML = icon(element.dataset.icon);
});
async function saveCard(path, payload) {
  if (preview) throw new Error('Demo data is read-only.');
  await request('/api/cards' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  await load('Card updated.');
}
const cardsPanel = $('cards-panel');
const renderCards = mountCards(cardsPanel, mountCardProfiles(cardsPanel),
  (props) => uiLab.openRecordDialog(props), saveCard,
  (path, options) => preview ? demoRequest(path, options) : request(path, options),
  (message) => uiLab.notify(message, 'error'));

const propertyFlows = mountPropertyFlows({
  getData: () => data, getUi: () => uiLab, isAvailable: () => ready && !preview, request, load, today,
});

const uiLab = mountUiLab({
  creditSaved: () => void load('Credit registered.'),
  agendaSaved: () => void load('Agenda atualizada.'),
  refreshDaily: () => void refreshDaily(true),
  reviewProperty: propertyFlows.reviewPayment,
  paymentSaved: (expense) => void load(expense ? 'Payment registered.' : 'Receipt registered.'),
  assistantActivity: (saved) => { if (saved) void load('Change recorded by the finance assistant.'); if (currentPage() === 'logs') void loadAudit(); },
  toggleOverviewValues() {
    hideOverviewValues = !hideOverviewValues;
    localStorage.setItem(visibilityKey, String(hideOverviewValues));
    document.body.dataset.hideOverviewValues = String(hideOverviewValues);
    uiLab.renderActions(preview, ready, hideOverviewValues, data.accounts, data.cards?.items ?? []);
  },
  newEntry: (type, restoreFocus, onBackToPicker) => openEditor(type, restoreFocus, undefined, onBackToPicker),
  date(range) {
    const page = currentPage();
    pageRanges[page] = range;
    if (page === 'patrimonio') listPages.payments = listPages.propertyDue = 0;
    if (page === 'compromissos') listPages.agendaPropertyDue = 0;
    if (page === 'lancamentos') refreshMovementFilters();
    else render();
    if (page === 'logs') loadAudit();
  },
  currency(value) {
    pageCurrencies[currentPage()] = value;
    if (currentPage() === 'compromissos') listPages.agendaPropertyDue = 0;
    if (currentPage() === 'lancamentos') refreshMovementFilters();
    else render();
  },
  transfers(visible) {
    showTransfers = visible;
    refreshMovementFilters();
  },
  demo() {
    beforeDemo = { page: currentPage(), range: pageRanges.painel, currency: pageCurrencies.painel };
    delete pageRanges.painel;
    delete pageCurrencies.painel;
    previousCurrency = activeCurrency;
    preview = true;
    dailyDate = undefined;
    dailyRequest?.abort();
    uiLab.dismissDaily();
    if (currentPage() !== 'painel') location.hash = 'painel';
    render();
    window.scrollTo(0, 0);
  },
  exitDemo() {
    preview = false;
    const url = new URL(location.href);
    if (url.searchParams.has('demo')) { url.searchParams.delete('demo'); history.replaceState(null, '', url); }
    activeCurrency = previousCurrency ?? 'EUR';
    if (beforeDemo) {
      pageRanges.painel = beforeDemo.range;
      pageCurrencies.painel = beforeDemo.currency;
      if (currentPage() !== beforeDemo.page) location.hash = beforeDemo.page;
      beforeDemo = undefined;
    }
    void load();
  },
  search(query) {
    searchQuery = query;
    if (currentPage() !== 'lancamentos') location.hash = 'lancamentos';
    else refreshMovementFilters();
  },
});
let auditVersion = 0;
function loadAudit() {
  uiLab.renderAudit(++auditVersion, pageRanges.logs ?? null, preview,
    preview ? demoData(demoMonth, today).audit_events : undefined);
}

$('forecast-chart-link').addEventListener('click', () => {
  $('month-projection').scrollIntoView({ block: 'start' });
});
window.addEventListener('hashchange', () => {
  clearTimeout(searchTimer);
  void load();
  if (currentPage() === 'logs') void loadAudit();
});
load();
if (currentPage() === 'logs') void loadAudit();
