const dateAt = (year, month, day) => new Date(Date.UTC(year, month, day));
const iso = (date) => date.toISOString().slice(0, 10);
const dayMonth = (date) => iso(date).slice(5).split('-').reverse().join('/');

export const dayMs = 86_400_000;
export const shiftDay = (day, offset) => iso(new Date(Date.parse(day) + offset * dayMs));
export const inRange = (day, range) => !range || (day >= range.start && day <= range.end);
export const daysBetween = (start, end) => Math.round((Date.parse(end) - Date.parse(start)) / dayMs);
export function monthRange(month) {
  const [year, number] = month.split('-').map(Number);
  return { start: month + '-01', end: iso(dateAt(year, number, 0)) };
}

export function rangeBuckets(rows, range) {
  const size = daysBetween(range.start, range.end) + 1;
  const width = Math.max(1, Math.ceil(size / 8));
  return Array.from({length: Math.ceil(size / width)}, (_, index) => {
    const start = shiftDay(range.start, index * width);
    const end = shiftDay(range.start, Math.min(size - 1, (index + 1) * width - 1));
    const label = dayMonth(new Date(start));
    const detail = start === end ? start : `${start} a ${end}`;
    const bucket = { label, detail, income: 0, expense: 0 };
    for (const row of rows) {
      if (row.kind !== 'transfer' && inRange(row.occurred_on, {start, end})) bucket[row.kind] += Number(row.cents);
    }
    return bucket;
  });
}

export function forecastWindow(rows, range, today) {
  const result = { carry: 0, unknown: 0, income: 0, expense: 0, remittances: 0, entries: [] };
  for (const row of rows) {
    if (row.kind !== 'income' && row.kind !== 'expense') continue;
    const date = row.forecast && row.occurred_on < today ? today : row.occurred_on;
    if (date > range.end) continue;
    if (row.cents == null) {
      result.unknown++;
      continue;
    }
    const amount = Number(row.cents);
    const cents = row.kind === 'income' ? amount : -amount;
    if (date < range.start) {
      result.carry += cents;
    } else {
      if (row.propertyRemittance) result.remittances += cents;
      else result[row.kind] += amount;
      result.entries.push({ date, cents });
    }
  }
  return result;
}

export function expenseCycles(series, end) {
  const cycles = [{ date: series.next_on, cents: series.expected_cents }];
  if (series.frequency === 'once') return cycles;
  const anchor = Number(series.anchor_on.slice(-2));
  let cursor = series.scheduled_on;
  while (cursor < end) {
    if (series.frequency === 'weekly') {
      cursor = shiftDay(cursor, 7);
    } else {
      const [year, month] = cursor.split('-').map(Number);
      const offset = ({ monthly: 1, quarterly: 3, yearly: 12 })[series.frequency];
      const start = dateAt(year, month - 1 + offset, 1);
      const last = dateAt(start.getUTCFullYear(), start.getUTCMonth() + 1, 0).getUTCDate();
      cursor = iso(dateAt(start.getUTCFullYear(), start.getUTCMonth(), Math.min(anchor, last)));
    }
    if (cursor <= end) cycles.push({ date: cursor, cents: series.base_cents });
  }
  return cycles;
}
