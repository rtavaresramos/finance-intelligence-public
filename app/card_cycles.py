"""Billing cycles, cycle rules and statement lookup."""
from calendar import monthrange

from recurring import next_date, number


def month_after(value):
    first = value.replace(day=1)
    return next_date(first, first, "monthly")


def on_day(month, nominal):
    return month.replace(day=min(nominal, monthrange(month.year, month.month)[1]))


def days_for(card, month):
    rows = card.get("cycle_rules", ())
    return next((rule for rule in reversed(rows) if rule["effective_month"] <= month), card)


def dates_for(card, cycle):
    rule = days_for(card, cycle)
    close = on_day(cycle, rule["close_day"])
    due_month = month_after(cycle) if rule["due_day"] <= rule["close_day"] else cycle
    return close, on_day(due_month, rule["due_day"])


def cycle_dates(card, occurred):
    cycle = occurred.replace(day=1)
    if occurred >= dates_for(card, cycle)[0]:
        cycle = month_after(cycle)
    return cycle, *dates_for(card, cycle)


def cycle_rules(db, card_id):
    return db.execute("SELECT * FROM card_cycle_rules WHERE card_id=%s ORDER BY effective_month",
                      (card_id,)).fetchall()


def card_for(db, card_id):
    card = db.execute("SELECT * FROM cards WHERE id=%s FOR UPDATE", (number(card_id),)).fetchone()
    if not card:
        raise ValueError("Card unavailable.")
    card["cycle_rules"] = cycle_rules(db, card["id"])
    return card


def statement_for(db, card, cycle, close, due):
    db.execute("""INSERT INTO card_statements (card_id, cycle, closes_on, due_on)
                  VALUES (%s,%s,%s,%s) ON CONFLICT (card_id, cycle) DO NOTHING""",
               (card["id"], cycle, close, due))
    return db.execute("SELECT * FROM card_statements WHERE card_id=%s AND cycle=%s FOR UPDATE",
                      (card["id"], cycle)).fetchone()
