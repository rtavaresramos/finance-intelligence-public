type CurrencyFlow = {
  currency: string;
  buckets: { label: string; detail: string; income: number; expense: number }[];
}

export type CashFlowProps = { series: CurrencyFlow[]; incomeLabel: string };

export function CashFlow({ series, incomeLabel }: CashFlowProps) {
  return <>
    <div className="panel-header"><h2 id="flow-title">Cash flow</h2></div>
    <div className="cash-flow-content">
      {series.map((item) => <CurrencyChart key={item.currency} {...item} showCurrency={series.length > 1} incomeLabel={incomeLabel} />)}
    </div>
  </>;
}

function CurrencyChart({ currency, buckets, showCurrency, incomeLabel }: CurrencyFlow & { showCurrency: boolean; incomeLabel: string }) {
  const format = new Intl.NumberFormat('en', { style: 'currency', currency });
  const money = (cents: number) => format.format(cents / 100);
  const income = buckets.reduce((sum, bucket) => sum + bucket.income, 0);
  const scale = Math.max(0, ...buckets.flatMap((bucket) => [bucket.income, bucket.expense]));

  return (
    <section className="currency-flow" aria-label={`Cash flow em ${currency}`}>
      {showCurrency && <h3 className="currency-section-label">{currency}</h3>}
        <p>{incomeLabel}</p>
        <strong className="cash-flow-total">{money(income)}</strong>
        {scale ? (
          <>
            <ol className={`cash-bars ${buckets.length > 8 ? 'cash-bars-dense' : ''}`}>
              {buckets.map((bucket, index) => {
                const detail = `${bucket.detail} · Receitas ${money(bucket.income)} · Despesas ${money(bucket.expense)}`;
                return (
                  <li key={bucket.detail} tabIndex={0} data-hint={detail} aria-label={detail}
                    className={index === buckets.length - 1 ? 'last-bucket' : undefined}>
                    <div className="cash-bars-pair" aria-hidden="true">
                      <span style={{ height: `${bucket.income / scale * 100}%` }} />
                      <span style={{ height: `${bucket.expense / scale * 100}%` }} />
                    </div>
                    <span aria-hidden="true">{bucket.label}</span>
                  </li>
                );
              })}
            </ol>
            <div className="legend"><span><i />Income</span><span><i />Expenses</span></div>
          </>
        ) : <p className="empty">Nenhuma receita ou despesa neste período.</p>}
    </section>
  );
}
