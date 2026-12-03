from datetime import datetime
from zoneinfo import ZoneInfo

from finance import cents, expense_assignment, create_movement, protected_cash_movement, text_field
from recurring import day, next_date, number

KINDS = {"installment": "Installment purchase", "card": "Credit card", "loan": "Loan"}


def values(db, data, stored=None):
    kind = data.get("kind")
    if not isinstance(kind, str) or kind not in KINDS:
        raise ValueError("Select the credit type.")
    total = cents(data, "amount")
    count = number(data.get("count"))
    if not 1 <= count <= 360 or total < count:
        raise ValueError("Check the total and number of installments (up to 360).")
    account = number(data.get("account_id"))
    card_id = None
    provider = data.get("provider")
    if kind == "card":
        selected = data.get("card_id")
        if selected is None:
            raise ValueError("Select the card used.")
        card_id = number(selected)
        card = db.execute("""
            SELECT c.name, source.currency, payer.currency AS paying_currency
            FROM cards c JOIN accounts source ON source.id=c.account_id
            JOIN accounts payer ON payer.id=%s WHERE c.id=%s FOR SHARE OF c
        """, (account, card_id)).fetchone()
        if not card:
            raise ValueError("Check the card used and the paying account.")
        if card["currency"] != card["paying_currency"]:
            raise ValueError("Choose a paying account in the card currency.")
        provider = card["name"]
    if not isinstance(provider, str) or not 1 <= len(provider.strip()) <= 80:
        raise ValueError("Enter the credit source in up to 80 characters.")
    return (text_field(data, "name", 120), kind, provider.strip(),
            *expense_assignment(db, data, stored), account, total,
            count, day(data.get("first_due")), card_id)


def historical_count(data, count):
    paid = data.get("paid_count")
    if paid is None:
        return 0
    if type(paid) is not int or not 0 <= paid < count:
        raise ValueError("Enter how many installments are already paid. At least one must remain.")
    return paid


def create_plan(db, data):
    name, kind, provider, category, category_id, account, total, count, first, card_id = values(db, data)
    paid = historical_count(data, count)
    payer = db.execute("SELECT currency FROM accounts WHERE id=%s FOR SHARE", (account,)).fetchone()
    if not payer or ("currency" in data and data["currency"] != payer["currency"]):
        raise ValueError("Check the paying account and credit currency.")
    plan = db.execute("""INSERT INTO credit_plans (name, kind, provider, category, category_id, account_id, total_cents, card_id)
                         VALUES (%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
                      (name, kind, provider, category, category_id, account, total, card_id)).fetchone()["id"]
    write_schedule(db, plan, total, count, first, paid)
    return plan


def write_schedule(db, plan, total, count, first, paid=0):
    base, remainder = divmod(total, count)
    due = first
    rows = []
    for index in range(count):
        rows.append((plan, index + 1, due, base + (index < remainder), index < paid))
        due = next_date(due, first, "monthly")
    with db.cursor() as cursor:
        cursor.executemany("INSERT INTO credit_installments (plan_id, number, due_on, cents, paid_before_tracking) VALUES (%s,%s,%s,%s,%s)", rows)


def lock_plan(db, data):
    plan = db.execute("SELECT * FROM credit_plans WHERE id=%s AND cancelled_at IS NULL FOR UPDATE",
                      (number(data.get("plan_id")),)).fetchone()
    if not plan:
        raise ValueError("Credit unavailable.")
    return plan


def update_plan(db, data):
    plan = lock_plan(db, data)
    name, kind, provider, category, category_id, account, total, count, first, card_id = values(db, data, plan)
    installments = db.execute(
        "SELECT number, due_on, movement_id, paid_before_tracking FROM credit_installments WHERE plan_id=%s ORDER BY number",
        (plan["id"],),
    ).fetchall()
    linked = any(row["movement_id"] is not None for row in installments)
    historical = sum(row["paid_before_tracking"] for row in installments)
    if linked or historical:
        if account != plan["account_id"]:
            raise ValueError("Keep the paying account of a plan that already has paid installments.")
        if not linked:
            if count != len(installments) or total != plan["total_cents"]:
                raise ValueError("Keep the total and number of installments of a plan with payments.")
            paid = historical_count(data, count) if data.get("paid_count") is not None else historical
            if first != installments[0]["due_on"] or paid != historical:
                due = first
                rows = []
                for row in installments:
                    rows.append((due, row["number"] <= paid, plan["id"], row["number"]))
                    due = next_date(due, first, "monthly")
                with db.cursor() as cursor:
                    cursor.executemany(
                        """UPDATE credit_installments SET due_on=%s, paid_before_tracking=%s
                           WHERE plan_id=%s AND number=%s""", rows,
                    )
        db.execute("UPDATE credit_plans SET name=%s, kind=%s, provider=%s, category=%s, category_id=%s, card_id=%s WHERE id=%s",
                   (name, kind, provider, category, category_id, card_id, plan["id"]))
    else:
        paid = historical_count(data, count)
        db.execute("""UPDATE credit_plans SET name=%s, kind=%s, provider=%s, category=%s, category_id=%s, account_id=%s,
                      total_cents=%s, card_id=%s WHERE id=%s""", (name, kind, provider, category, category_id, account, total, card_id, plan["id"]))
        db.execute("DELETE FROM credit_installments WHERE plan_id=%s", (plan["id"],))
        write_schedule(db, plan["id"], total, count, first, paid)
    return plan["id"]


def cancel_plan(db, data):
    plan = lock_plan(db, data)
    db.execute("UPDATE credit_plans SET cancelled_at=now() WHERE id=%s", (plan["id"],))
    return plan["id"]


def pay(db, data):
    plan = lock_plan(db, data)
    installment = db.execute("SELECT * FROM credit_installments WHERE plan_id=%s AND number=%s",
                             (plan["id"], number(data.get("number")))).fetchone()
    if not installment:
        raise ValueError("Installment unavailable.")
    if installment["paid_before_tracking"]:
        raise ValueError("This installment was already marked as paid during registration.")
    if installment["movement_id"]:
        return installment["movement_id"]
    today = datetime.now(ZoneInfo("Europe/Berlin")).date()
    category_id = plan["category_id"]
    if category_id is None:
        raise ValueError("Review the legacy credit category before settling the installment.")
    category, _ = expense_assignment(db, {"category_id": category_id}, plan)
    existing = data.get("movement_id")
    if existing is not None:
        movement = db.execute("SELECT * FROM movements WHERE id=%s FOR UPDATE", (number(existing),)).fetchone()
        if not movement or movement["kind"] != "expense" or movement["account_id"] != plan["account_id"] or movement["occurred_on"] > today:
            raise ValueError("Select an expense already made on the paying account.")
        if protected_cash_movement(db, existing):
            raise ValueError("This entry is already reconciled with Assets or a remittance.")
        if db.execute("SELECT 1 FROM card_payments WHERE movement_id=%s", (existing,)).fetchone():
            raise ValueError("This debit is already linked to a card statement.")
        allocated = db.execute("SELECT COALESCE(sum(cents), 0) AS total FROM credit_installments WHERE movement_id=%s",
                               (existing,)).fetchone()["total"]
        if allocated + installment["cents"] > movement["cents"]:
            raise ValueError("The amount still available in the entry does not cover this installment.")
        if db.execute("SELECT 1 FROM recurring_receipts WHERE movement_id=%s", (existing,)).fetchone():
            raise ValueError("This entry was already used to settle a recurrence.")
        if category_id and allocated and movement["category_id"] != category_id:
            raise ValueError("Installments linked to the same debit must have the same category.")
        if category_id:
            db.execute("UPDATE movements SET category=%s, category_id=%s WHERE id=%s",
                       (category, category_id, existing))
        movement_id = existing
    else:
        paid_on = day(data.get("date"))
        if paid_on > today:
            raise ValueError("Enter a payment date up to today.")
        amount = installment["cents"]
        if db.execute("""SELECT 1 FROM movements WHERE kind='expense' AND account_id=%s
                         AND occurred_on=%s AND cents=%s LIMIT 1""", (plan["account_id"], paid_on, amount)).fetchone():
            raise ValueError("An expense with the same date, account, and amount already exists. Enter the entry ID to link.")
        movement_id = create_movement(db, {
            "kind": "expense", "description": plan["name"], "category": category,
            "category_id": category_id,
            "amount": f"{amount // 100}.{amount % 100:02d}", "occurred_on": paid_on.isoformat(),
            "account_id": plan["account_id"],
        }, inherited_category=plan)
    db.execute("UPDATE credit_installments SET movement_id=%s WHERE plan_id=%s AND number=%s",
               (movement_id, plan["id"], installment["number"]))
    return movement_id


def plans(db):
    return db.execute("""
        SELECT p.*, COALESCE(card.name, p.provider) AS provider, a.currency, a.name AS account_name, COALESCE(c.name, p.category) AS category,
               (SELECT jsonb_agg(jsonb_build_object('number', i.number, 'due_on', i.due_on, 'cents', i.cents,
                       'movement_id', i.movement_id, 'paid_before_tracking', i.paid_before_tracking) ORDER BY i.number)
                FROM credit_installments i WHERE i.plan_id=p.id) AS installments
        FROM credit_plans p JOIN accounts a ON a.id=p.account_id LEFT JOIN categories c ON c.id=p.category_id
        LEFT JOIN cards card ON card.id=p.card_id
        ORDER BY p.cancelled_at NULLS FIRST, p.id DESC
    """).fetchall()


def review_plan(db, data):
    name, kind, provider, category, category_id, account, total, count, first, card_id = values(db, data)
    paid = historical_count(data, count)
    payer = db.execute("SELECT name, currency FROM accounts WHERE id=%s", (account,)).fetchone()
    if not payer or data.get("currency") != payer["currency"]:
        raise ValueError("Check the paying account and credit currency.")
    return {"Name": name, "Type": KINDS[kind], "Credit source": provider,
            "Categoria": category, "Conta pagadora": payer["name"], "Parcelas": str(count),
            "First due date": first.isoformat(), "Installments already paid": str(paid),
            "Total a pagar": f"{total // 100},{total % 100:02d} {payer['currency']}"}
