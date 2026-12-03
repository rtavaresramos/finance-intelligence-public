export const $ = (id) => document.getElementById(id);
export const currencies = ['EUR', 'BRL', 'USD', 'GBP', 'CHF'];
export const kinds = { income: 'Income', expense: 'Expense', transfer: 'Transfer' };
export const dateLabel = (date) => date.split('-').reverse().join('/');
export const html = (value) => String(value).replace(/[&<>"']/g, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
export const money = (cents, currency) => new Intl.NumberFormat('en', { style: 'currency', currency }).format(cents / 100);
export const empty = (message) => `<p class="empty">${message}</p>`;
export const periodOf = (row) => row.occurred_on.slice(0, 7);
export const total = (rows, kind) => rows.filter((row) => row.kind === kind).reduce((sum, row) => sum + Number(row.cents), 0);
