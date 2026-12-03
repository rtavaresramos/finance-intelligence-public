import { createRoot } from 'react-dom/client';
import { CardAction, CardStatements, dateLabel, money, type Statement } from './card-statements';

type Card = {
  id: number;
  name: string;
  account_name: string;
  currency: string;
  limit_cents: number;
};
type Report = {
  bills: Statement[];
  recurring: { id: number; card_id: number; description: string; ends_before?: string | null }[];
  exposure: Map<number, number>;
};

export function mountCardProfiles(panel: HTMLElement) {
  const root = createRoot(panel);
  return (cards: Card[], hasAccounts: boolean, report: Report | null, today: string, preview = false) => {
    root.render(report ? <CardProfiles cards={cards} hasAccounts={hasAccounts} report={report} today={today} preview={preview} />
      : <p className="card-page-empty">Return to your data to manage cards.</p>);
  };
}

function CardProfiles({ cards, hasAccounts, report, today, preview = false }: {
  cards: Card[];
  hasAccounts: boolean;
  report: Report;
  today: string;
  preview?: boolean;
}) {
  const statements = report.bills.map((bill, index) => ({ bill, index }));
  return <>
    <div className="card-page-toolbar">
      {hasAccounts && !preview && <CardAction id={0} action="new" primary>New card</CardAction>}
    </div>
    {cards.length === 0 && <p className="card-page-empty">
      {hasAccounts ? 'No card registered.' : 'Add a paying account to register a card.'}
    </p>}
    {cards.map((card) => {
      const bills = statements.filter(({ bill }) => bill.card_id === card.id);
      const outstanding = Math.max(0, report.exposure.get(card.id) ?? 0);
      const next = bills.find(({ bill }) => bill.due_on >= today &&
        (bill.balance > 0 || (bill.official_cents == null && bill.occurrences.some((item) => item.cents == null))));
      const nubank = /\bnubank\b/i.test(card.name) || /\bnubank\b/i.test(card.account_name);
      return <article key={card.id} className="card-profile" aria-labelledby={`card-name-${card.id}`}>
        <div className="card-profile-grid">
          <div className={`card-illustration-frame card-illustration${nubank ? ' card-illustration-nubank' : ''}`} aria-hidden="true">
            <span className="card-chip" />
            {nubank ? <img src="/nubank-mark.svg" alt="" width={62} height={35} /> : <span className="card-network-symbol" />}
          </div>
          <div className="card-profile-info">
            <div><h2 id={`card-name-${card.id}`}>{card.name}</h2>
              <p className="card-account">{card.account_name} · {card.currency}</p></div>
            <div className="card-availability"><span>Estimated available</span>
              <strong>{money(card.limit_cents - outstanding, card.currency)}</strong></div>
            <div className="card-limit-track" aria-hidden="true">
              <span style={{ width: `${card.limit_cents ? Math.min(100, 100 * outstanding / card.limit_cents) : 0}%` }} />
            </div>
            <dl className="card-metrics">
              <div><dt>Total limit</dt><dd>{money(card.limit_cents, card.currency)}</dd></div>
              <div><dt>Next due date</dt><dd>{next ? dateLabel(next.bill.due_on) : '—'}</dd></div>
            </dl>
            <div className="card-profile-actions">
              {!preview && <>
                <CardAction id={card.id} action="edit-card">Edit card</CardAction>
                <CardAction id={card.id} action="installments">Add future installments</CardAction>
              </>}
            </div>
          </div>
        </div>
        <section className="card-statement-section" aria-labelledby={`card-statements-${card.id}`}>
          <h3 id={`card-statements-${card.id}`}>Statements</h3>
          {report.recurring.filter((rule) => rule.card_id === card.id && !rule.ends_before).map((rule) =>
            <div key={rule.id} className="budget-heading budget-row">
              <span>{rule.description} · Recurring</span>
              <div className="card-profile-actions">
                <CardAction id={rule.id} action="edit-series">Edit</CardAction>
                <CardAction id={rule.id} action="stop-series">End</CardAction>
              </div>
            </div>)}
          {bills.length ? <CardStatements statements={bills} currency={card.currency} today={today} readOnly={preview} />
            : <p className="budget-caption">No statement recorded.</p>}
        </section>
      </article>;
    })}
  </>;
}
