"""Card billing and cash settlement."""
from datetime import datetime
from uuid import UUID
from zoneinfo import ZoneInfo

from card_cycles import card_for, cycle_dates, cycle_rules, dates_for, month_after, statement_for
from finance import cents, expense_assignment, create_movement, protected_cash_movement, text_field
from recurring import day, next_date, number


def card_values(db, data, lock=False):
    name = text_field(data, "name", 80)
    account = number(data.get("account_id"))
    limit = cents(data, "limit")
    close, due = number(data.get("close_day")), number(data.get("due_day"))
    if limit <= 0:
        raise ValueError("Informe um limite positivo.")
    if max(close, due) > 31:
        raise ValueError("Informe dias de fechamento e vencimento entre 1 e 31.")
    account_row = db.execute("SELECT * FROM accounts WHERE id=%s" + (" FOR SHARE" if lock else ""),
                             (account,)).fetchone()
    if not account_row:
        raise ValueError("Paying account unavailable.")
    opening = cents(data, "opening") if data.get("opening") else 0
    opening_close = day(data.get("opening_close")) if opening else None
    opening_due = day(data.get("opening_due")) if opening else None
    if opening and opening_due < opening_close:
        raise ValueError("O vencimento deve ser no fechamento ou depois.")
    return name, account_row, limit, close, due, opening, opening_close, opening_due


def create(db, data):
    name, account, limit, close, due, opening, cutoff, due_on = card_values(db, data, lock=True)
    card_id = db.execute("""INSERT INTO cards (name,account_id,close_day,due_day,limit_cents)
                           VALUES (%s,%s,%s,%s,%s) RETURNING id""",
                         (name, account["id"], close, due, limit)).fetchone()["id"]
    if opening:
        card = card_for(db, card_id)
        statement = statement_for(db, card, cutoff.replace(day=1), cutoff, due_on)
        db.execute("""INSERT INTO card_charges (statement_id,description,purchased_on,cents)
                      VALUES (%s,'Saldo inicial',%s,%s)""",
                   (statement["id"], cutoff, opening))
    return card_id


def charge(db, data):
    card = card_for(db, data.get("card_id"))
    description = text_field(data, "description", 120)
    purchased = day(data.get("occurred_on"))
    processed = day(data["processed_on"]) if data.get("processed_on") else None
    total = cents(data, "amount")
    count = number(data.get("count", 1))
    first = number(data.get("first_installment", 1))
    if data.get("per_installment") is True:
        total *= count - first + 1
    if not first <= count <= 360 or total < count - first + 1 or total > 99999999999:
        raise ValueError("Confira os valores e a quantidade de parcelas.")
    cycle, close, due = cycle_dates(card, processed or purchased)
    if data.get("cycle") or data.get("cycle_month"):
        cycle = day(data.get("cycle") or data["cycle_month"] + "-01").replace(day=1)
        close, due = dates_for(card, cycle)
    recurring_id = data.get("recurring_id")
    occurrence = day(data["occurrence_on"]) if recurring_id is not None else None
    rule = None
    if recurring_id is not None:
        recurring_id = number(recurring_id)
        rule = db.execute("SELECT * FROM card_recurring WHERE id=%s AND card_id=%s FOR UPDATE",
                          (recurring_id, card["id"])).fetchone()
        if not rule or count != 1 or (rule["ends_before"] and occurrence >= rule["ends_before"]):
            raise ValueError("Select a recurrence of this card for a one-time charge.")
        scheduled = rule["starts_on"]
        while scheduled < occurrence:
            scheduled = next_date(scheduled, rule["starts_on"], rule["frequency"])
        if scheduled != occurrence:
            raise ValueError("The date must match an occurrence of the series.")
        existing = db.execute("SELECT id FROM card_charges WHERE recurring_id=%s AND occurrence_on=%s",
                              (recurring_id, occurrence)).fetchone()
        if existing:
            return existing["id"]
    category, category_id = expense_assignment(db, {} if rule else data, rule)
    if category_id is None:
        raise ValueError("Revise a categoria legada da assinatura em Categorias antes de confirmar.")
    base, remainder = divmod(total, count - first + 1)
    group = None
    for index in range(first, count + 1):
        statement = statement_for(db, card, cycle, close, due)
        charge_id = db.execute("""INSERT INTO card_charges
            (statement_id,description,category,category_id,purchased_on,processed_on,cents,installment,installment_count,series_id,recurring_id,occurrence_on)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
            (statement["id"], description, category, category_id, purchased, processed, base + (index-first < remainder),
             index if count > 1 else None, count if count > 1 else None, group, recurring_id, occurrence)).fetchone()["id"]
        group = group or charge_id
        cycle = month_after(cycle)
        close, due = dates_for(card, cycle)
    return group


def locked_bill(db, data):
    if data.get("statement_id") is None and data.get("card_id") is not None:
        card = card_for(db, data["card_id"])
        cycle = day(data.get("cycle")).replace(day=1)
        close, due = dates_for(card, cycle)
        statement_id = statement_for(db, card, cycle, close, due)["id"]
    else:
        statement_id = number(data.get("statement_id"))
    bill = db.execute("""SELECT s.*, c.account_id, c.name FROM card_statements s
                        JOIN cards c ON c.id=s.card_id WHERE s.id=%s FOR UPDATE OF s""",
                     (statement_id,)).fetchone()
    if not bill:
        raise ValueError("Statement unavailable.")
    return bill


def confirm(db, data):
    bill = locked_bill(db, data)
    close, due = day(data.get("closes_on")), day(data.get("due_on"))
    if due < close:
        raise ValueError("O vencimento deve ser no fechamento ou depois.")
    total = cents(data, "amount")
    db.execute("UPDATE card_statements SET closes_on=%s,due_on=%s,official_cents=%s WHERE id=%s",
               (close, due, total, bill["id"]))
    return bill["id"]


def pay(db, data):
    bill = locked_bill(db, data)
    try:
        key = UUID(data.get("request_key", ""))
    except (ValueError, TypeError, AttributeError):
        raise ValueError("Invalid payment identifier.")
    previous = db.execute("SELECT id,statement_id FROM card_payments WHERE request_key=%s", (key,)).fetchone()
    if previous:
        if previous["statement_id"] != bill["id"]:
            raise ValueError("Identifier already used in another statement.")
        return previous["id"]
    today = datetime.now(ZoneInfo("Europe/Berlin")).date()
    movement_id = data.get("movement_id")
    created = movement_id is None
    if created:
        paid_on = day(data.get("date"))
        if paid_on > today:
            raise ValueError("Enter the effective debit date.")
        amount = cents(data, "amount")
        if db.execute("""SELECT 1 FROM movements WHERE account_id=%s AND occurred_on=%s
                         AND cents=%s AND kind='expense'""", (bill["account_id"], paid_on, amount)).fetchone():
            raise ValueError("A debit with this date and amount already exists. Use Link debit.")
        movement_id = create_movement(db, {"kind":"expense", "account_id":bill["account_id"],
            "description": "Statement · " + bill["name"], "category": "Statement settlement",
            "occurred_on":paid_on.isoformat(), "amount":f"{amount // 100}.{amount % 100:02d}"})
    else:
        movement_id = number(movement_id)
        movement = db.execute("SELECT * FROM movements WHERE id=%s FOR UPDATE", (movement_id,)).fetchone()
        if not movement or movement["kind"] != "expense" or movement["account_id"] != bill["account_id"] or movement["occurred_on"] > today:
            raise ValueError("Select a debit made on the paying account.")
        if protected_cash_movement(db, movement_id):
            raise ValueError("This entry is already reconciled with Assets or a remittance.")
        if db.execute("""
            SELECT 1 FROM credit_installments WHERE movement_id=%s
            UNION ALL SELECT 1 FROM recurring_receipts WHERE movement_id=%s
        """, (movement_id, movement_id)).fetchone():
            raise ValueError("The debit is already linked to an installment plan or a recurrence.")
        if db.execute("SELECT 1 FROM card_payments WHERE movement_id=%s", (movement_id,)).fetchone():
            raise ValueError("The debit is already linked to a statement.")
    return db.execute("""INSERT INTO card_payments (statement_id,movement_id,created_movement,request_key)
                         VALUES (%s,%s,%s,%s) RETURNING id""",
                      (bill["id"], movement_id, created, key)).fetchone()["id"]


def unlink(db, data):
    bill = locked_bill(db, data)
    payment = db.execute("DELETE FROM card_payments WHERE id=%s AND statement_id=%s RETURNING *",
                         (number(data.get("payment_id")), bill["id"])).fetchone()
    if not payment:
        raise ValueError("Payment unavailable.")
    if payment["created_movement"]:
        db.execute("DELETE FROM movements WHERE id=%s", (payment["movement_id"],))
    return payment["id"]


def snapshot(db):
    cards = db.execute("""SELECT c.*, a.currency, a.name AS account_name FROM cards c
                         JOIN accounts a ON a.id=c.account_id ORDER BY c.id""").fetchall()
    rules = db.execute("SELECT * FROM card_cycle_rules ORDER BY effective_month").fetchall()
    for card in cards:
        card["cycle_rules"] = [rule for rule in rules if rule["card_id"] == card["id"]]
    statements = db.execute("SELECT * FROM card_statements ORDER BY due_on, id").fetchall()
    charges = db.execute("SELECT ch.*, COALESCE(c.name, ch.category) AS category FROM card_charges ch LEFT JOIN categories c ON c.id=ch.category_id ORDER BY ch.purchased_on, ch.id").fetchall()
    payments = db.execute("""SELECT p.*, m.cents, m.occurred_on FROM card_payments p
                             JOIN movements m ON m.id=p.movement_id ORDER BY m.occurred_on, p.id""").fetchall()
    recurring = db.execute("SELECT r.*, COALESCE(c.name, r.category) AS category FROM card_recurring r LEFT JOIN categories c ON c.id=r.category_id ORDER BY r.id").fetchall()
    return {"recurring": recurring, "items": cards, "statements": statements, "charges": charges, "payments": payments}


def schedule(db, data, stored=None):
    card = card_for(db, data.get("card_id"))
    frequency = data.get("frequency")
    if frequency not in ("weekly", "monthly", "quarterly", "yearly"):
        raise ValueError("Frequency unavailable.")
    amount = cents(data, "amount") if data.get("amount") not in ("", None) else None
    if amount is not None and amount <= 0:
        raise ValueError("Informe um valor positivo ou deixe em branco.")
    category, category_id = expense_assignment(db, data, stored)
    if category_id is None:
        raise ValueError("Selecione uma categoria ativa da despesa.")
    return db.execute("""INSERT INTO card_recurring (card_id,description,category,category_id,starts_on,frequency,cents)
                         VALUES (%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
                      (card["id"], text_field(data,"description",120), category, category_id,
                       day(data.get("occurred_on")), frequency, amount)).fetchone()["id"]


def update_schedule(db, data):
    card = card_for(db, data.get("card_id"))
    series_id = number(data.get("series_id"))
    rule = db.execute("SELECT * FROM card_recurring WHERE id=%s AND card_id=%s AND ends_before IS NULL FOR UPDATE",
                      (series_id, card["id"])).fetchone()
    if not rule:
        raise ValueError("Recurrence unavailable.")
    effective = day(data.get("effective"))
    today = datetime.now(ZoneInfo("Europe/Berlin")).date()
    if effective <= today:
        raise ValueError("Choose a future date to change the series.")
    if db.execute("SELECT 1 FROM card_charges WHERE recurring_id=%s AND occurrence_on >= %s",
                  (series_id, effective)).fetchone():
        raise ValueError("The series already has a confirmed charge in this interval.")
    db.execute("UPDATE card_recurring SET ends_before=%s WHERE id=%s", (effective, series_id))
    return series_id if data.get("cancel") is True else schedule(db, {**data, "occurred_on": effective.isoformat()}, rule)


def adjust(db, data):
    bill = locked_bill(db, data)
    amount = cents(data, "amount")
    if not amount:
        raise ValueError("Informe o valor positivo ou negativo do ajuste.")
    return db.execute("""INSERT INTO card_charges (statement_id,description,purchased_on,cents)
                         VALUES (%s,%s,%s,%s) RETURNING id""",
                      (bill["id"], text_field(data,"description",120), day(data.get("date")), amount)).fetchone()["id"]


def migrate(db, data):
    bill = locked_bill(db, data)
    plan = db.execute("""SELECT * FROM credit_plans WHERE id=%s AND kind='card'
                         AND cancelled_at IS NULL FOR UPDATE""", (number(data.get("plan_id")),)).fetchone()
    if not plan or plan["account_id"] != bill["account_id"] or bill["official_cents"] is not None:
        raise ValueError("Select an estimated statement and an active standalone credit from the same account.")
    if plan["card_id"] is not None and plan["card_id"] != bill["card_id"]:
        raise ValueError("Select a statement from the card linked to the credit.")
    rows = db.execute("""SELECT * FROM credit_installments WHERE plan_id=%s
                         AND movement_id IS NULL AND NOT paid_before_tracking""", (plan["id"],)).fetchall()
    amount = sum(row["cents"] for row in rows)
    if len(rows) > 1:
        raise ValueError("Migrate only standalone statements with an open due date. Keep other plans in Credit and installments.")
    if not amount:
        raise ValueError("The standalone statement has no pending balance.")
    db.execute("""INSERT INTO card_charges (statement_id,description,purchased_on,cents)
                  VALUES (%s,%s,%s,%s)""", (bill["id"], plan["name"], bill["closes_on"], amount))
    db.execute("UPDATE credit_plans SET cancelled_at=now() WHERE id=%s", (plan["id"],))
    return bill["id"]


def move_charge(db, data):
    card = card_for(db, data.get("card_id"))
    item = db.execute("""SELECT ch.*, s.card_id FROM card_charges ch
                         JOIN card_statements s ON s.id=ch.statement_id
                         WHERE ch.id=%s AND s.card_id=%s""", (number(data.get("charge_id")), card["id"])).fetchone()
    if not item or not item["category"]:
        raise ValueError("Select a purchase from this card.")
    cycle = day(text_field(data, "cycle_month", 7) + "-01")
    close, due = dates_for(card, cycle)
    destination = statement_for(db, card, cycle, close, due)
    db.execute("UPDATE card_charges SET statement_id=%s WHERE id=%s", (destination["id"], item["id"]))
    return item["id"]


def update_card(db, data):
    card = card_for(db, data.get("card_id"))
    name = text_field(data, "name", 80)
    limit = cents(data, "limit")
    close, due = number(data.get("close_day")), number(data.get("due_day"))
    if limit <= 0 or max(close, due) > 31:
        raise ValueError("Confira o limite e os dias de fechamento e vencimento.")
    if data.get("effective_month"):
        month = day(text_field(data, "effective_month", 7) + "-01")
        current = datetime.now(ZoneInfo("Europe/Berlin")).date().replace(day=1)
        if month <= current:
            raise ValueError("Select a future month to change the cycle.")
        db.execute("""INSERT INTO card_cycle_rules (card_id,effective_month,close_day,due_day)
                      VALUES (%s,%s,%s,%s) ON CONFLICT (card_id,effective_month)
                      DO UPDATE SET close_day=EXCLUDED.close_day,due_day=EXCLUDED.due_day""",
                   (card["id"], month, close, due))
        updated = card_for(db, card["id"])
        statements = db.execute("""SELECT id, cycle FROM card_statements
                                   WHERE card_id=%s AND cycle >= %s AND official_cents IS NULL
                                   AND NOT EXISTS (SELECT 1 FROM card_payments WHERE statement_id=card_statements.id)
                                   FOR UPDATE""", (card["id"], month)).fetchall()
        for row in statements:
            new_close, new_due = dates_for(updated, row["cycle"])
            db.execute("UPDATE card_statements SET closes_on=%s,due_on=%s WHERE id=%s", (new_close, new_due, row["id"]))
    db.execute("UPDATE cards SET name=%s,limit_cents=%s WHERE id=%s", (name, limit, card["id"]))
    return card["id"]


def review_card(db, data):
    name, account, limit, close, due, opening, cutoff, due_on = card_values(db, data)
    currency = account["currency"]
    review = {"Card": name, "Paying account": account["name"], "Currency": currency,
              "Limite": f"{limit / 100:.2f} {currency}", "Dia de fechamento": str(close),
              "Dia de vencimento": str(due)}
    if opening:
        review.update({"Saldo inicial da fatura": f"{opening / 100:.2f} {currency}",
                       "Fechamento inicial": cutoff.isoformat(), "Vencimento inicial": due_on.isoformat()})
    return review


def review_charge(db, data, action):
    card = db.execute("""SELECT c.*, a.currency FROM cards c JOIN accounts a ON a.id=c.account_id
                        WHERE c.id=%s""", (number(data.get("card_id")),)).fetchone()
    if not card:
        raise ValueError("Select a registered card.")
    description = text_field(data, "description", 120)
    category, _ = expense_assignment(db, data)
    occurred = day(data.get("occurred_on"))
    amount = cents(data, "amount") if data.get("amount") is not None else None
    card["cycle_rules"] = cycle_rules(db, card["id"])
    cycle, _, due = cycle_dates(card, occurred)
    statement = db.execute("SELECT due_on FROM card_statements WHERE card_id=%s AND cycle=%s",
                           (card["id"], cycle)).fetchone()
    review = {"Card": card["name"], "Description": description, "Category": category,
              "Data": occurred.isoformat(), "Vencimento estimado": (statement["due_on"] if statement else due).isoformat(),
              "Valor": f"{amount / 100:.2f} {card['currency']}" if amount is not None else "A definir"}
    if action == "card_charge":
        count = number(data.get("count"))
        if amount is None or not 1 <= count <= 360 or amount < count:
            raise ValueError("Confira o valor e as parcelas.")
        review["Parcelas"] = str(count)
    else:
        labels = {"weekly": "Semanal", "monthly": "Mensal", "quarterly": "Trimestral", "yearly": "Anual"}
        frequency = data.get("frequency")
        if frequency not in labels or (amount is not None and amount <= 0):
            raise ValueError("Check the frequency and amount.")
        review["Frequency"] = labels[frequency]
    return review


WRITES = {"card_create": create, "card_update": update_card, "card_charge": charge, "card_confirm": confirm,
          "card_pay": pay, "card_unlink": unlink, "card_recurring": schedule,
          "card_update_recurring": update_schedule, "card_adjust": adjust, "card_migrate": migrate, "card_move_charge": move_charge}
