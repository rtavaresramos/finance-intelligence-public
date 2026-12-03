import { $ } from './display.js';

export const reporting = (page) => ['painel', 'analises'].includes(page);

const wideReports = window.matchMedia('(min-width: 761px)');
const reportColumns = {
  painel: [
    ['overview', 'daily-activity', 'month-projection', 'flow', 'transactions'],
    ['agenda-preview', 'breakdown', 'category-budgets', 'asset-evolution', 'accumulated-result', 'accounts'],
  ],
  analises: [
    ['daily-activity', 'flow'],
    ['breakdown', 'category-budgets', 'accumulated-result'],
  ],
};
const cardHomes = reportColumns.painel.flat().map((id) => {
  const card = $(id);
  const anchor = document.createComment(id);
  card.before(anchor);
  return { card, anchor };
});
let columnLayout;

export function layoutReports(page) {
  const layout = wideReports.matches && Object.hasOwn(reportColumns, page) ? page : null;
  if (layout !== columnLayout) {
    for (const { card, anchor } of cardHomes) {
      if (anchor.nextSibling !== card) anchor.after(card);
    }
    reportColumns[layout]?.forEach((ids, index) => {
      const column = $(index === 0 ? 'analysis-activity-column' : 'analysis-category-column');
      column.append(...ids.map($));
    });
    columnLayout = layout;
  }
  const overview = page === 'painel';
  $('projection-pair').hidden = !overview || layout === 'painel';
  $('month-projection').hidden = !overview;
  $('asset-evolution').hidden = !overview;
  $('records-pair').hidden = layout === 'painel';
  $('visual-insights').hidden = Boolean(layout) || !reporting(page);
}

export function bindReportLayout(currentPage) {
  wideReports.addEventListener('change', () => layoutReports(currentPage()));
}
