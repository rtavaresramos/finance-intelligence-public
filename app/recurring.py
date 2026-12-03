from calendar import monthrange
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from category_catalog import automatic_category, movement_category
from finance import cents, create_movement, protected_cash_movement, text_field

FREQUENCIES = {"once": "Pontual", "weekly": "Semanal", "monthly": "Mensal", "quarterly": "Trimestral", "yearly": "Anual"}
CREATE = ("recurring_income", "recurring_expense")
ACTIONS = (*CREATE, "recurring_income_update", "recurring_income_receipt")


def number(value):
    if type(value) is not int or not 0 < value < 2**63:
        raise ValueError("Select a valid record.")
    return value


def day(value):
    if not isinstance(value, str):
        raise ValueError("Informe uma data no formato AAAA-MM-DD.")
    try:
        result = date.fromisoformat(value)
    except ValueError:
        raise ValueError("Informe uma data no formato AAAA-MM-DD.") from None
    if result.isoformat() != value or not 1900 <= result.year <= 9900:
        raise ValueError("Enter a valid date in YYYY-MM-DD format.")
    return result


def amount(data, optional=False):
    if optional and data.get("amount") is None:
        return None
    value = cents(data, "amount")
    if value <= 0:
        raise ValueError("Informe um valor positivo.")
    return value


def money(value):
    return "Variable" if value is None else f"{value // 100},{value % 100:02d}"


def next_date(current, anchor, frequency):
    if frequency == "weekly":
        return current + timedelta(days=7)
    offset = {"monthly": 1, "quarterly": 3, "yearly": 12}[frequency]
    years, month_index = divmod(current.month - 1 + offset, 12)
    year, month = current.year + years, month_index + 1
    return date(year, month, min(anchor.day, monthrange(year, month)[1]))


def accounts_for(db, destination, source):
    ids = [number(destination)]
    if source is not None:
        ids.append(number(source))
    accounts = {a["id"]: a for a in db.execute(
        "SELECT id, name, currency FROM accounts WHERE id = ANY(%s)", (ids,),
    ).fetchall()}
    if len(accounts) != len(ids):
        raise ValueError("Select valid and distinct accounts.")
    target = accounts[destination]
    origin = accounts.get(source)
    if origin and origin["currency"] != target["currency"]:
        raise ValueError("The accounts of a transfer must have the same currency.")
    return target, origin


def series_for(db, payload, lock):
    row = db.execute("SELECT * FROM recurring_income WHERE id = %s AND archived_at IS NULL" + (" FOR UPDATE" if lock else ""),
                     (number(payload.get("series_id")),)).fetchone()
    if not row:
        raise ValueError("Recurring income not found.")
    if payload.get("version", row["version"]) != row["version"]:
        raise ValueError("The recurrence changed. Prepare a new proposal.")
    return row


def series_category(db, payload, direction, stored=None):
    supplied = "category_id" in payload or payload.get("category") is not None
    if payload.get("source_id") is not None:
        if supplied:
            raise ValueError("The category of internal transfers is automatic.")
        return None, None
    if stored and not stored["source_id"]:
        stored = {**stored, "kind": direction}
        if not supplied:
            return stored["category"], stored["category_id"]
    else:
        stored = None
    if not supplied and direction == "income":
        # Pending income proposals from older versions did not carry a category.
        return automatic_category(db, "one_time_income" if payload["frequency"] == "once" else "recurring_income")
    label = None if "category_id" in payload else payload.get("category")
    if label is not None:
        label = text_field(payload, "category", 60)
    elif "category_id" not in payload:
        raise ValueError("Selecione uma categoria da despesa.")
    existing = stored if label is None or (stored and stored["category"]) else None
    category, category_id = movement_category(db, payload, direction, label, existing, strict_legacy=True)
    if category_id is None and (not stored or stored["category"] != category):
        raise ValueError("Select an active category of the recurrence type in Categories.")
    return category, category_id


def prepare(db, action, payload, lock=False, stored=None):
    if action in CREATE:
        expense = action == "recurring_expense"
        name = text_field(payload, "name", 80)
        if expense:
            if payload.get("source_id") is not None:
                raise ValueError("Informe apenas a conta pagadora para uma despesa.")
        frequency = payload.get("frequency")
        if not isinstance(frequency, str) or frequency not in FREQUENCIES:
            raise ValueError("Choose one-time, weekly, monthly, quarterly, or yearly frequency.")
        target, source = accounts_for(db, payload.get("account_id"), payload.get("source_id"))
        if payload.get("currency") != target["currency"]:
            raise ValueError("The currency must match the destination account.")
        when, value = day(payload.get("date")), amount(payload, optional=not expense)
        category, _ = series_category(db, payload, "expense" if expense else "income", stored)
        classification = {"Category": "Transfer" if source else category} if source or category else {}
        if expense:
            return {**classification, "Nome": name, "Conta pagadora": target["name"], "Moeda": target["currency"],
                    "Frequency": FREQUENCIES[frequency], "Next due date": when.isoformat(), "Expected amount": money(value)}
        return {**classification, "Receita": name, "Conta de destino": target["name"], "Moeda": target["currency"],
                "Origin": source["name"] if source else "External", "Frequency": FREQUENCIES[frequency],
                "Next receipt": when.isoformat(), "Expected amount": money(value)}
    series = series_for(db, payload, lock)
    target, source = accounts_for(db, series["account_id"], series["source_id"])
    if series["frequency"] == "once" and db.execute(
        "SELECT 1 FROM recurring_receipts WHERE series_id = %s", (series["id"],),
    ).fetchone():
        raise ValueError("This one-time receipt was already registered.")
    current = series["override_on"] or series["next_on"]
    if day(payload.get("cycle_date")) != current:
        raise ValueError("The informed cycle is not the next open receipt.")
    review = {"Receita": series["name"], "Conta de destino": target["name"],
              "Moeda": target["currency"], "Ciclo": current.isoformat()}
    if action == "recurring_income_update":
        scope = payload.get("scope")
        if scope not in ("cycle", "future"):
            raise ValueError("Indicate whether the change applies only to the current cycle or to the following ones.")
        change_date, change_amount = payload.get("date"), payload.get("amount")
        if change_date is None and change_amount is None:
            raise ValueError("Informe uma nova data ou um novo valor.")
        if change_date is not None:
            new_date = day(change_date)
            if scope == "future" and db.execute(
                "SELECT 1 FROM recurring_receipts WHERE series_id = %s AND scheduled_on >= %s",
                (series["id"], new_date),
            ).fetchone():
                raise ValueError("The new date must be after the cycles already received.")
            review["Nova data"] = new_date.isoformat()
        if change_amount is not None:
            review["Novo valor"] = money(amount(payload))
        review["Apply to"] = "Current cycle" if scope == "cycle" else "Current cycle and following"
        return review
    review["Categoria"] = series_display_category(db, series)
    cents_paid, paid_on = amount(payload), day(payload.get("date"))
    if series["direction"] == "expense" and paid_on > datetime.now(ZoneInfo("Europe/Berlin")).date():
        raise ValueError("Enter a payment date up to today.")
    movement_id = payload.get("movement_id")
    expected = ("transfer", source["id"], target["id"]) if source else (series["direction"], target["id"], None)
    if movement_id is not None:
        movement = db.execute("SELECT * FROM movements WHERE id = %s FOR UPDATE", (number(movement_id),)).fetchone()
        if not movement or (movement["kind"], movement["account_id"], movement["target_id"]) != expected or (
            movement["cents"], movement["occurred_on"]
        ) != (cents_paid, paid_on):
            raise ValueError("The entry must match the date, amount, and accounts of the receipt.")
        if protected_cash_movement(db, movement_id):
            raise ValueError("This entry is already reconciled with Assets or a remittance.")
        if db.execute("""
            SELECT 1 FROM recurring_receipts WHERE movement_id = %s
            UNION ALL SELECT 1 FROM card_payments WHERE movement_id = %s
            UNION ALL SELECT 1 FROM credit_installments WHERE movement_id = %s
        """, (movement_id,) * 3).fetchone():
            raise ValueError("This entry is already linked to another settlement.")
    else:
        duplicates = db.execute(
            """SELECT m.id FROM movements m WHERE m.kind = %s AND m.account_id = %s
               AND m.target_id IS NOT DISTINCT FROM %s AND m.cents = %s AND m.occurred_on = %s
               AND NOT EXISTS (SELECT 1 FROM recurring_receipts r WHERE r.movement_id = m.id)
               ORDER BY m.id LIMIT 5""",
            (*expected, cents_paid, paid_on),
        ).fetchall()
        if duplicates:
            ids = ", ".join(str(row["id"]) for row in duplicates)
            raise ValueError(f"A compatible entry was already found ({ids}). Enter the ID to link.")
    return {**review, "Recebido em": paid_on.isoformat(), "Valor recebido": money(cents_paid),
            "Origem": source["name"] if source else "Externa",
            "Entry": f"Link #{movement_id}" if movement_id else "Create new"}


def write(db, payload, *, action):
    prepare(db, action, payload, lock=True)
    if action in CREATE:
        when = day(payload["date"])
        direction = "expense" if action == "recurring_expense" else "income"
        category, category_id = series_category(db, payload, direction)
        return db.execute(
            """INSERT INTO recurring_income (name, account_id, source_id, frequency, expected_cents, anchor_on, next_on, direction, category, category_id)
               VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id""",
            (text_field(payload, "name", 80), payload["account_id"], payload.get("source_id"), payload["frequency"],
             amount(payload, optional=True), when, when,
             direction, category, category_id),
        ).fetchone()["id"]
    series = series_for(db, payload, lock=False)
    if action == "recurring_income_update":
        when, value = payload.get("date"), amount(payload, optional=True)
        if payload["scope"] == "cycle":
            db.execute("""UPDATE recurring_income SET override_on = COALESCE(%s, override_on),
                          override_cents = COALESCE(%s, override_cents), version = version + 1 WHERE id = %s""",
                       (when, value, series["id"]))
        else:
            db.execute("""UPDATE recurring_income SET anchor_on = COALESCE(%s, anchor_on),
                          next_on = COALESCE(%s, next_on), expected_cents = COALESCE(%s, expected_cents),
                          override_on = CASE WHEN %s::date IS NULL THEN override_on ELSE NULL END,
                          override_cents = CASE WHEN %s::bigint IS NULL THEN override_cents ELSE NULL END,
                          version = version + 1 WHERE id = %s""", (when, when, value, when, value, series["id"]))
        return series["id"]
    movement_id = settle_movement(db, series, payload)
    db.execute("INSERT INTO recurring_receipts (series_id, scheduled_on, movement_id) VALUES (%s,%s,%s)",
               (series["id"], series["next_on"], movement_id))
    if series["frequency"] == "once":
        db.execute("UPDATE recurring_income SET version = version + 1 WHERE id = %s", (series["id"],))
    else:
        following = next_date(series["next_on"], series["anchor_on"], series["frequency"])
        db.execute("""UPDATE recurring_income SET next_on = %s, override_on = NULL, override_cents = NULL,
                      version = version + 1 WHERE id = %s""", (following, series["id"]))
    return movement_id


def series_display_category(db, series):
    if series["source_id"]:
        return "Transfer"
    if series["category_id"] is not None:
        category, _ = movement_category(db, {"category_id": series["category_id"]}, series["direction"], None, series)
        return category
    raise ValueError("Review the legacy recurrence category in Categories before settlement.")


def settle_movement(db, series, payload):
    source = series["source_id"]
    category_id = series["category_id"] if not source else None
    category = series_display_category(db, series)
    movement_id = payload.get("movement_id")
    if movement_id is not None:
        if category_id is not None:
            db.execute("UPDATE movements SET category = %s, category_id = %s WHERE id = %s",
                       (category, category_id, movement_id))
        return movement_id
    return create_movement(db, {
        "kind": "transfer" if source else series["direction"], "description": series["name"],
        "category": category, **({"category_id": category_id} if category_id is not None else {}),
        "amount": payload["amount"], "occurred_on": payload["date"],
        "account_id": source or series["account_id"], "target_id": series["account_id"] if source else None,
    }, inherited_category=series if category_id is not None else None)



def agenda(db):
    return db.execute("""
        SELECT r.id, r.name, r.frequency, r.account_id, r.source_id, r.version, r.direction,
               CASE WHEN r.source_id IS NULL THEN COALESCE(c.name, r.category) END AS category,
               CASE WHEN r.source_id IS NULL THEN r.category_id END AS category_id,
               r.anchor_on, r.next_on AS scheduled_on, r.expected_cents AS base_cents,
               COALESCE(r.override_on, r.next_on) AS next_on,
               COALESCE(r.override_cents, r.expected_cents) AS expected_cents,
               a.name AS account_name, a.currency
        FROM recurring_income r JOIN accounts a ON a.id = r.account_id
        LEFT JOIN categories c ON c.id = r.category_id
        WHERE r.archived_at IS NULL AND (r.frequency <> 'once' OR NOT EXISTS (
            SELECT 1 FROM recurring_receipts receipt WHERE receipt.series_id = r.id
        ))
        ORDER BY next_on, r.id
    """).fetchall()


def edit_series(db, series, payload):
    if number(payload.get("version")) != series["version"]:
        raise ValueError("The recurrence changed. Reload the agenda.")
    expense = series["direction"] == "expense"
    prepare(db, "recurring_expense" if expense else "recurring_income", payload, stored=series)
    category, category_id = series_category(db, payload, series["direction"], series)
    when, value = day(payload["date"]), amount(payload, optional=True)
    frequency = payload["frequency"]
    same_frequency = frequency == series["frequency"]
    keep_dates = same_frequency and when == (series["override_on"] or series["next_on"])
    keep_amounts = same_frequency and value == (series["override_cents"] or series["expected_cents"])
    if not keep_dates and db.execute(
        "SELECT 1 FROM recurring_receipts WHERE series_id = %s AND scheduled_on >= %s",
        (series["id"], when),
    ).fetchone():
        raise ValueError("The next date must be after the cycles already received.")
    db.execute("""UPDATE recurring_income SET name=%s, account_id=%s, source_id=%s, frequency=%s,
                  expected_cents=%s, anchor_on=%s, next_on=%s, override_on=%s, override_cents=%s,
                  category=%s, category_id=%s, version=version+1 WHERE id=%s""",
               (text_field(payload, "name", 80), payload["account_id"], payload.get("source_id"),
                frequency, series["expected_cents"] if keep_amounts else value,
                series["anchor_on"] if keep_dates else when, series["next_on"] if keep_dates else when,
                series["override_on"] if keep_dates else None, series["override_cents"] if keep_amounts else None,
                category, category_id, series["id"]))
