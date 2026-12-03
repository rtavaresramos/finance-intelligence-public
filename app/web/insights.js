import { smoothChartLine } from './ui-lab.js';
import { daysBetween, shiftDay } from './cash-flow-data.js';
const dayLabel = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' });
const monthLabel = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });

function rangeDates({start, end}) {
  return Array.from({ length: daysBetween(start, end) + 1 },
    (_, index) => new Date(shiftDay(start, index)));
}

export function activityCalendar(rows, range) {
  const dates = rangeDates(range);
  const offset = (dates[0].getUTCDay() + 6) % 7;
  const counts = new Map(dates.map((date) => [date.toISOString().slice(0, 10), 0]));
  for (const { occurred_on: date } of rows) {
    if (counts.has(date)) counts.set(date, counts.get(date) + 1);
  }
  const peak = Math.max(1, ...counts.values());
  const columns = Math.ceil((dates.length + offset) / 7);
  const cells = [];
  const months = [];
  for (const [index, date] of dates.entries()) {
    const column = Math.floor((index + offset) / 7) + 1;
    const row = (index + offset) % 7 + 1;
    const count = counts.get(date.toISOString().slice(0, 10));
    const level = Math.ceil(count / peak * 4);
    const quantity = `${count} ${count === 1 ? 'transaction' : 'transactions'}`;
    const label = dayLabel.format(date);
    cells.push(`<button type="button" class="activity-day" data-level="${level}" tabindex="${index === 0 ? 0 : -1}"
      aria-label="${label}, ${quantity}" data-date="${label}" data-count="${quantity}" style="grid-area:${row}/${column}"></button>`);
    if (index === 0 || date.getUTCDate() === 1) {
      months.push(`<span class="activity-month" style="grid-area:8/${column}/9/span ${Math.min(3, columns - column + 1)}">${monthLabel.format(date).replace('.', '')}</span>`);
    }
  }
  return `<div class="activity-scroll">
    <div class="activity-grid" role="group" aria-label="Daily activity. Use the arrow keys to navigate." style="--activity-weeks:${columns}">
      ${cells.join('')}${months.join('')}
    </div>
  </div>
  <div class="activity-tooltip" popover="manual" aria-hidden="true"><strong></strong><span></span></div>
  <div class="activity-legend" aria-label="Transaction intensity for the period">
    <span><i data-level="0" aria-hidden="true"></i>No activity</span>
    <span>Less ${[1, 2, 3, 4].map((level) => `<i data-level="${level}" aria-hidden="true"></i>`).join('')} More</span>
  </div>`;
}

export function bindActivityCalendar(container) {
  const grid = container.querySelector('.activity-grid');
  const tooltip = container.querySelector('.activity-tooltip');
  const days = [...grid.querySelectorAll('.activity-day')];
  const hide = () => tooltip.hidePopover();
  function show(day) {
    tooltip.firstElementChild.textContent = day.dataset.count;
    tooltip.lastElementChild.textContent = day.dataset.date;
    tooltip.showPopover();
    const bounds = day.getBoundingClientRect();
    const margin = 8;
    const width = tooltip.offsetWidth;
    const height = tooltip.offsetHeight;
    const left = Math.min(innerWidth - width - margin, Math.max(margin, bounds.left + (bounds.width - width) / 2));
    const top = bounds.top >= height + margin * 2 ? bounds.top - height - margin : bounds.bottom + margin;
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }
  for (const day of days) {
    day.addEventListener('pointerenter', () => show(day));
    day.addEventListener('pointerleave', hide);
    day.addEventListener('focus', () => show(day));
    day.addEventListener('blur', hide);
  }
  container.querySelector('.activity-scroll').addEventListener('scroll', hide);
  grid.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hide();
    const step = { ArrowRight: 7, ArrowLeft: -7, ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const index = days.indexOf(event.target);
    const next = days[index + step];
    if (!next) return;
    event.target.tabIndex = -1;
    next.tabIndex = 0;
    next.focus();
  });
}

export function monthlyEvolution(groups, range, money) {
  const dates = rangeDates(range);
  return groups.map(({ currency, current }) => {
    const changes = new Map();
    for (const row of current) {
      if (row.kind === 'transfer') continue;
      const sign = row.kind === 'income' ? 1 : -1;
      changes.set(row.occurred_on, (changes.get(row.occurred_on) || 0) + sign * Number(row.cents));
    }
    const heading = `<h3 class="currency-section-label">${currency}</h3>`;
    if (!changes.size) return `<section class="insight-series">${heading}<p class="empty">No income or expense in this period.</p></section>`;
    let running = 0;
    const values = dates.map((date) => {
      running += changes.get(date.toISOString().slice(0, 10)) || 0;
      return running;
    });
    const low = values.reduce((min, value) => Math.min(min, value), 0);
    const high = values.reduce((max, value) => Math.max(max, value), 0);
    const y = (value) => 84 - 72 * (value - low) / (high - low || 1);
    const path = smoothChartLine(values, (index) => index * 320 / Math.max(1, values.length - 1), y) + ' H320';
    const gradient = 'evolution-fill-' + currency;
    return `<section class="insight-series">${heading}<strong class="insight-total">${money(running, currency)}</strong>
      <svg class="insight-line" viewBox="0 0 320 96" preserveAspectRatio="none" role="img" aria-label="Daily evolution in ${currency}">
        <line x1="0" x2="320" y1="${y(0)}" y2="${y(0)}" />
        <defs><linearGradient id="${gradient}" x2="0%" y2="100%">
          <stop stop-color="var(--primary)" stop-opacity=".19" /><stop offset="100%" stop-color="var(--primary)" stop-opacity=".04" />
        </linearGradient></defs>
        <path d="${path} V${y(0)} H0 Z" fill="url(#${gradient})" />
        <path d="${path}" class="insight-stroke" />
      </svg>
      <div class="insight-axis"><span>${dayLabel.format(dates[0])}</span><span>${dayLabel.format(dates.at(-1))}</span></div></section>`;
  }).join('');
}
