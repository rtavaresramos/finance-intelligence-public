import { addDays, addMonths, endOfMonth, format, parseISO, startOfMonth } from 'date-fns';
import { Button } from './vendor/components/ui/button';
import { CustomSelect } from './vendor/components/ui/select';
import { DatePicker } from './vendor/components/ui/date-picker';

export type DateRange = { start: string; end: string };

export function PeriodFilter({ range, fallback, currency, currencies, onApply, onCurrency }: {
  range: DateRange | null; fallback: DateRange; currency: string; currencies: string[];
  onApply: (range: DateRange | null) => void; onCurrency: (currency: string) => void;
}) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
  const base = parseISO(today);
  const presets = [
    { label: '30 days', end: addDays(base, 29) },
    { label: '3 months', end: addDays(addMonths(base, 3), -1) },
    { label: '6 months', end: addDays(addMonths(base, 6), -1) },
  ];
  const formatDay = (date: Date) => format(date, 'yyyy-MM-dd');
  const month = parseISO(range?.start || today);
  function selectMonth(offset: number) {
    const next = addMonths(month, offset);
    onApply({ start: formatDay(startOfMonth(next)), end: formatDay(endOfMonth(next)) });
  }

  return (
    <div className="period-filter">
      <Button type="button" size="sm" variant="outline" onClick={() => selectMonth(-1)}>Previous month</Button>
      <DatePicker id="period-range" range={range ?? undefined} size="sm" presets={[]}
        rangePresets={presets.map(({ label, end }) => ({ label, start: today, end: formatDay(end) }))}
        placeholder="Select a date range" onRangeChange={onApply} />
      <Button type="button" size="sm" variant="outline" onClick={() => selectMonth(1)}>Next month</Button>
      <Button size="sm" type="button" variant="ghost" onClick={() => onApply(null)}>
        {fallback.start ? 'Current month' : 'Clear date range'}
      </Button>
      {currencies.length > 0 && <CustomSelect aria-label="Currency" value={currency} size="sm" triggerClassName="w-auto min-w-36"
        options={[{ value: 'all', label: 'All currencies' }, ...currencies.map((code) => ({ value: code, label: code }))]}
        onValueChange={onCurrency} />}
    </div>
  );
}
