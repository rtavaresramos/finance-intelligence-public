import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { ArrowDownLeft, ArrowUpRight, Wallet } from "lucide-react";
import { MetricCard } from "./vendor/components/ui/metric-card";
import { SegmentedControlRoot, SegmentedControlContent, SegmentedControlList, SegmentedControlTrigger } from "./vendor/components/ui/segmented-control";

type CashFlow = [label: string, income: number, spending: number];

const month: CashFlow[] = [
  ["Week 1", 900, 640], ["Week 2", 510, 480], ["Week 3", 890, 710],
  ["Week 4", 1190, 860], ["Week 5", 790, 590],
];

const periods = [
  { value: "month", label: "Month" },
  { value: "quarter", label: "3 months" },
  { value: "year", label: "YTD" },
];

const sampleMonths: CashFlow[] = [
  ["Jan", 3850, 3030], ["Feb", 3900, 2870], ["Mar", 4200, 3410],
  ["Apr", 3950, 3140], ["May", 4420, 3230], ["Jun", 4080, 3590],
  ["Jul", 4350, 3060], ["Aug", 4120, 3260], ["Sep", 4460, 3470],
  ["Oct", 4320, 3380],
];

const currency = new Intl.NumberFormat("en-IE", {
  style: "currency", currency: "EUR", maximumFractionDigits: 0,
});

function total(rows: CashFlow[]): [number, number] {
  return rows.reduce(([income, spending], [, earned, spent]) => [income + earned, spending + spent], [0, 0]);
}

function CashFlowPanel({ rows }: { rows: CashFlow[] }) {
  const [income, spending] = total(rows);
  const max = Math.max(...rows.flatMap(([, earned, spent]) => [earned, spent]));
  return <>
    <div className="preview-metrics" data-crest-anchor>
      <MetricCard title="Net cash flow" value={currency.format(income - spending)} icon={<Wallet size={15} />} />
      <MetricCard title="Income" value={currency.format(income)} icon={<ArrowDownLeft size={15} />} />
      <MetricCard title="Spending" value={currency.format(spending)} icon={<ArrowUpRight size={15} />} />
    </div>
    <figure className="preview-chart">
      <figcaption><strong>Money in and out</strong><span className="chart-key"><span>Income</span><span>Spending</span></span></figcaption>
      <ul className="chart-bars">
        {rows.map(([label, earned, spent]) => (
          <li key={label} aria-label={`${label}: income ${currency.format(earned)}, spending ${currency.format(spent)}`}>
            <div className="bar-pair" aria-hidden="true">
              <i style={{ height: `${earned / max * 100}%` }} />
              <i style={{ height: `${spent / max * 100}%` }} />
            </div>
            <span aria-hidden="true">{label}</span>
          </li>
        ))}
      </ul>
    </figure>
  </>;
}

function LandingPreview() {
  const [posted, setPosted] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (posted) return;
    const timer = window.setTimeout(() => setPosted(true), 1900);
    return () => window.clearTimeout(timer);
  }, [posted]);

  const weeks = month.map<CashFlow>(([label, income, spending], index) =>
    [label, income + (posted && index === month.length - 1 ? 420 : 0), spending]);
  const months: CashFlow[] = [...sampleMonths, ["Nov", ...total(weeks)]];
  const series = { month: weeks, quarter: months.slice(-3), year: months };

  return <SegmentedControlRoot defaultValue="month" className="preview-body">
    <div className="preview-heading">
      <div><p>OVERVIEW</p><h2>Cash flow</h2></div>
      <SegmentedControlList aria-label="Cash flow period" size="sm">
        {periods.map(({ value, label }) => (
          <SegmentedControlTrigger key={value} value={value} size="sm">{label}</SegmentedControlTrigger>
        ))}
      </SegmentedControlList>
    </div>
    {periods.map(({ value }) => (
      <SegmentedControlContent key={value} value={value}>
        <CashFlowPanel rows={series[value as keyof typeof series]} />
      </SegmentedControlContent>
    ))}
    <p className="preview-event">{posted ? "Sample event · €420 freelance income recorded" : "Sample workspace · November 2026"}</p>
  </SegmentedControlRoot>;
}

const mount = document.getElementById("preview-root");
if (mount) createRoot(mount).render(<LandingPreview />);
