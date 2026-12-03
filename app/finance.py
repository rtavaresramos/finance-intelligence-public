from datetime import date
from decimal import Decimal, InvalidOperation
from unicodedata import normalize

from category_catalog import automatic_category, movement_category


def text_field(data, key, limit):
    value = data.get(key)
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= limit:
        raise ValueError(f"Confira o campo {key}.")
    return value.strip()


def cents(data, key):
    try:
        amount = Decimal(str(data[key]).replace(",", ".")) * 100
    except (KeyError, InvalidOperation):
        raise ValueError("Enter a valid amount with up to two decimal places.") from None
    if not amount.is_finite() or abs(amount) > 99999999999 or amount != amount.to_integral_value():
        raise ValueError("Enter a valid amount with up to two decimal places.")
    return int(amount)


def account_values(data):
    currency = data.get("currency")
    if currency not in ("EUR", "BRL", "USD", "GBP", "CHF"):
        raise ValueError("Select a valid currency.")
    return text_field(data, "name", 80), currency, cents(data, "opening")


def reserve_flag(data, default=False):
    value = data.get("is_reserve", default)
    if type(value) is not bool:
        raise ValueError("Check the reserve account flag.")
    return value


def create_account(db, data):
    return db.execute(
        "INSERT INTO accounts (name, currency, opening_cents, is_reserve) VALUES (%s, %s, %s, %s) RETURNING id",
        (*account_values(data), reserve_flag(data)),
    ).fetchone()["id"]


def movement_values(db, data, stored=None, *, strict_legacy=True):
    kind = data.get("kind")
    if kind not in ("income", "expense", "transfer"):
        raise ValueError("Select an entry type.")
    amount = cents(data, "amount")
    if amount <= 0:
        raise ValueError("O valor deve ser positivo.")
    try:
        occurred = date.fromisoformat(data["occurred_on"])
        account_id = int(data["account_id"])
        target_id = int(data["target_id"]) if kind == "transfer" else None
    except (KeyError, TypeError, ValueError):
        raise ValueError("Confira a data e as contas selecionadas.") from None
    accounts = db.execute(
        "SELECT id, currency FROM accounts WHERE id = ANY(%s)",
        ([account_id, target_id] if target_id is not None else [account_id],),
    ).fetchall()
    if len(accounts) != (2 if kind == "transfer" else 1):
        raise ValueError("Selecione as contas e, para transferir, use contas diferentes.")
    if kind == "transfer" and accounts[0]["currency"] != accounts[1]["currency"]:
        raise ValueError("Use two accounts in the same currency for a transfer.")
    description = text_field(data, "description", 120)
    label = None if "category_id" in data else (
        "Transfer" if kind == "transfer" else text_field(data, "category", 60)
    )
    category, category_id = movement_category(db, data, kind, label, stored, strict_legacy=strict_legacy)
    return occurred, kind, description, category, amount, account_id, target_id, category_id


def expense_assignment(db, data, stored=None):
    if stored and "category_id" not in data and "category" not in data:
        return stored["category"], stored["category_id"]
    label = None if "category_id" in data else text_field(data, "category", 60)
    current = {**stored, "kind": "expense"} if stored else None
    return movement_category(db, data, "expense", label, current, strict_legacy=True)


def create_movement(db, data, *, strict_legacy=False, inherited_category=None):
    return db.execute(
        """INSERT INTO movements (occurred_on, kind, description, category, cents, account_id, target_id, category_id)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s) RETURNING id""",
        movement_values(db, data, inherited_category, strict_legacy=strict_legacy),
    ).fetchone()["id"]


def assign_automatic_movement(db, movement_id, role):
    category, category_id = automatic_category(db, role)
    db.execute("UPDATE movements SET category=%s, category_id=%s WHERE id=%s", (category, category_id, movement_id))


def budget_values(data):
    month = text_field(data, "month", 7)
    try:
        period = date.fromisoformat(month + "-01")
    except ValueError:
        raise ValueError("Enter a valid month.") from None
    currency = data.get("currency")
    if currency not in ("EUR", "BRL", "USD", "GBP", "CHF"):
        raise ValueError("Select a valid currency.")
    category = normalize("NFC", text_field(data, "category", 60))
    limit = cents(data, "amount")
    if limit <= 0:
        raise ValueError("O limite deve ser positivo.")
    return period, currency, category, category.lower(), limit


def save_budget(db, data):
    values = budget_values(data)
    _, category_id = movement_category(db, {}, "expense", values[2], strict_legacy=True)
    saved = db.execute(
        """INSERT INTO category_budgets (month, currency, category, category_key, limit_cents, category_id)
           VALUES (%s, %s, %s, %s, %s, %s)
           ON CONFLICT (month, currency, category_key) DO UPDATE
           SET category = EXCLUDED.category, limit_cents = EXCLUDED.limit_cents,
               category_id = COALESCE(category_budgets.category_id, EXCLUDED.category_id)
           WHERE category_budgets.migrated_at IS NULL
           RETURNING id""",
        (*values, category_id),
    ).fetchone()
    if not saved:
        raise ValueError("The limit has already been migrated. Manage the budget in Categories or Analytics.")
    return saved["id"]


def protected_cash_movement(db, movement_id):
    return db.execute("""
        SELECT 1 FROM property_cash_links WHERE movement_id=%s
        UNION ALL SELECT 1 FROM property_due_payments WHERE movement_id=%s
        UNION ALL SELECT 1 FROM remittances WHERE %s IN (debit_id, credit_id, fee_id) LIMIT 1
    """, (movement_id,) * 3).fetchone() is not None


def reconcile_property_payment(db, data, *, unlink=False):
    try:
        statement_id, group, number = (int(data[key]) for key in ("statement_id", "group", "number"))
        if not all(0 < value < 2**31 for value in (statement_id, group, number)):
            raise ValueError
    except (KeyError, ValueError, TypeError, OverflowError):
        raise ValueError("Invalid installment.") from None

    # Serializes confirmations of an installment even when it appears in distinct statements.
    db.execute("LOCK TABLE property_cash_links IN SHARE ROW EXCLUSIVE MODE")
    row = db.execute("""
        SELECT lower(btrim(s.property_name)) AS property_key, s.property_name, s.contract_on, p.paid_cents
        FROM property_statements s JOIN property_payments p ON p.statement_id = s.id
        WHERE s.id = %s AND p.installment_group = %s AND p.installment_number = %s
        FOR UPDATE OF s, p
    """, (statement_id, group, number)).fetchone()
    if not row:
        raise LookupError("Installment unavailable.")

    key = (row["property_key"], row["contract_on"], group, number)
    condition = "property_key=%s AND contract_on=%s AND installment_group=%s AND installment_number=%s"
    linked = db.execute("SELECT movement_id FROM property_cash_links WHERE " + condition, key).fetchone()
    if unlink:
        if linked:
            db.execute("DELETE FROM property_cash_links WHERE " + condition, key)
        return (linked["movement_id"], True) if linked else (None, False)

    if db.execute("""
        SELECT 1 FROM property_due d JOIN property_due_payments p ON p.due_id=d.id
        WHERE d.property_key=%s AND d.contract_on=%s AND d.installment_group=%s AND d.installment_number=%s
    """, key).fetchone():
        raise ValueError("The debit for this installment is already registered on the calendar due date.")
    movement_id = data.get("movement_id")
    if movement_id is not None:
        try:
            movement_id = int(movement_id)
            if not 0 < movement_id < 2**63:
                raise ValueError
        except (TypeError, ValueError, OverflowError):
            raise ValueError("Enter a valid entry ID.") from None
    if linked:
        if movement_id is None or movement_id == linked["movement_id"]:
            return linked["movement_id"], False
        raise ValueError("Unlink the current entry before choosing another.")

    if movement_id is None:
        _, category_id = automatic_category(db, "property")
        draft = {**data, "kind": "expense", "category_id": category_id,
                 "description": f"{row['property_name'][:85]} · " + ("Sinal" if group == 1 else f"Parcela {number}")}
        assignment = {"category_id": category_id}
        occurred, _, _, _, amount, account_id, _, _ = movement_values(db, draft, assignment)
        if db.execute("""
            SELECT 1 FROM movements WHERE account_id=%s AND occurred_on=%s AND cents=%s AND kind='expense'
        """, (account_id, occurred, amount)).fetchone():
            raise ValueError("A debit with this account, date, and amount already exists. Use Link payment.")
        movement_id = create_movement(db, draft, inherited_category=assignment)
    movement = db.execute("""
        SELECT m.*, a.currency FROM movements m JOIN accounts a ON a.id=m.account_id
        WHERE m.id=%s FOR UPDATE OF m
    """, (movement_id,)).fetchone()
    if not movement or movement["kind"] != "expense" or movement["currency"] != "BRL":
        raise ValueError("Choose a debit from a BRL account.")
    if movement["occurred_on"].isoformat() > data["today"]:
        raise ValueError("The debit date must be today or earlier.")
    if movement["cents"] != row["paid_cents"] and data.get("confirm_difference") is not True:
        raise ValueError("The debit amount differs from the settlement. Check both amounts before confirming.")
    if db.execute("""
        SELECT 1 FROM property_cash_links WHERE movement_id=%s
        UNION ALL SELECT 1 FROM card_payments WHERE movement_id=%s
        UNION ALL SELECT 1 FROM credit_installments WHERE movement_id=%s
        UNION ALL SELECT 1 FROM recurring_receipts WHERE movement_id=%s
        UNION ALL SELECT 1 FROM property_due_payments WHERE movement_id=%s
        UNION ALL SELECT 1 FROM remittances WHERE %s IN (debit_id, credit_id, fee_id) LIMIT 1
    """, (movement_id,) * 6).fetchone():
        raise ValueError("This entry is already linked to another payment.")
    assign_automatic_movement(db, movement_id, "property")
    db.execute("""
        INSERT INTO property_cash_links
            (property_key, contract_on, installment_group, installment_number, movement_id)
        VALUES (%s,%s,%s,%s,%s)
    """, (*key, movement_id))
    return movement_id, True


def change_record(db, resource, record_id, payload, payment=None):
    tables = {"accounts": ("accounts", "account"), "movements": ("movements", "movement"),
              "budgets": ("category_budgets", "budget"), "recurring-income": ("recurring_income", "recurring_income"),
              "property-statements": ("property_statements", "property")}
    table, action = tables[resource]
    stored = db.execute(f"SELECT * FROM {table} WHERE id = %s FOR UPDATE", (record_id,)).fetchone()
    if not stored or stored.get("archived_at") is not None:
        raise LookupError("Record unavailable.")
    if resource == "budgets" and stored.get("migrated_at"):
        raise ValueError("The limit has already been migrated. Manage the budget in Categories or Analytics.")
    if resource == "property-statements" and payment is None and (
        payload is None or payload.get("property_name", "").strip().lower() != stored["property_name"].strip().lower()
        or payload.get("contract_on") != stored["contract_on"].isoformat()
    ) and db.execute("""
        SELECT 1 FROM property_due WHERE property_key=lower(btrim(%s)) AND contract_on=%s
        UNION ALL SELECT 1 FROM property_valuations WHERE property_key=lower(btrim(%s)) AND contract_on=%s
        UNION ALL SELECT 1 FROM property_payment_components WHERE property_key=lower(btrim(%s)) AND contract_on=%s LIMIT 1
    """, (stored["property_name"], stored["contract_on"]) * 3).fetchone():
        raise ValueError("There are due dates, valuations, or components linked to this contract.")
    if resource == "property-statements" and db.execute("""
        SELECT 1 FROM property_cash_links
        WHERE property_key=lower(btrim(%s)) AND contract_on=%s
        AND (%s::integer IS NULL OR (installment_group=%s AND installment_number=%s)) LIMIT 1
    """, (stored["property_name"], stored["contract_on"], payment[0] if payment else None,
          *(payment or (None, None)))).fetchone():
        if payment or payload is None or (
            payload.get("property_name", "").strip().lower() != stored["property_name"].strip().lower()
            or payload.get("contract_on") != stored["contract_on"].isoformat()
        ):
            raise ValueError("Unlink the bank payment before changing this property reference.")
    if resource == "movements" and protected_cash_movement(db, record_id):
        raise ValueError("This entry is linked to Assets or a remittance. The change must preserve reconciliation.")
    if payment is not None:
        key = (record_id, *payment)
        if payload is None:
            result = db.execute("DELETE FROM property_payments WHERE statement_id=%s AND installment_group=%s AND installment_number=%s RETURNING statement_id", key)
        else:
            due = date.fromisoformat(text_field(payload, "due_on", 10))
            paid = date.fromisoformat(text_field(payload, "paid_on", 10))
            value = cents(payload, "amount")
            if paid > stored["as_of"] or value <= 0:
                raise ValueError("Check the amount and settlement date against the statement date.")
            result = db.execute("""UPDATE property_payments SET due_on=%s, paid_on=%s, paid_cents=%s
                                   WHERE statement_id=%s AND installment_group=%s AND installment_number=%s
                                   RETURNING statement_id""", (due, paid, value, *key))
        if not result.fetchone():
            raise LookupError("Payment unavailable.")
        return action
    if resource == "movements" and db.execute("SELECT 1 FROM card_payments WHERE movement_id=%s",
                                               (record_id,)).fetchone():
        raise ValueError("Unlink this payment on the statement before changing it.")
    if payload is None:
        if resource == "recurring-income":
            db.execute("UPDATE recurring_income SET archived_at = now(), version = version + 1 WHERE id = %s",
                       (record_id,))
        else:
            if resource == "property-statements":
                db.execute("DELETE FROM property_payments WHERE statement_id = %s", (record_id,))
            db.execute(f"DELETE FROM {table} WHERE id = %s", (record_id,))
        return action
    if resource == "movements":
        values = movement_values(db, payload, stored)
        linked = db.execute("SELECT 1 FROM recurring_receipts WHERE movement_id = %s", (record_id,)).fetchone()
        if linked and (values[1], *values[5:7]) != (stored["kind"], stored["account_id"], stored["target_id"]):
            raise ValueError("The type and accounts of a linked receipt must keep the link with the calendar.")
        credit_link = db.execute("""SELECT COALESCE(sum(cents), 0) AS total FROM credit_installments
                                    WHERE movement_id=%s""", (record_id,)).fetchone()["total"]
        if credit_link and (values[1] != "expense" or values[4] < credit_link or values[5] != stored["account_id"]):
            raise ValueError("Keep the account, expense type, and minimum amount of linked installments.")
        db.execute("""UPDATE movements SET occurred_on=%s, kind=%s, description=%s, category=%s, cents=%s,
                      account_id=%s, target_id=%s, category_id=%s WHERE id=%s""", (*values, record_id))
    elif resource == "accounts":
        name, currency, opening = account_values(payload)
        if currency != stored["currency"] and db.execute("""
            SELECT 1 FROM movements WHERE account_id = %s OR target_id = %s
            UNION ALL SELECT 1 FROM recurring_income WHERE account_id = %s OR source_id = %s
            UNION ALL SELECT 1 FROM credit_plans WHERE account_id = %s
            UNION ALL SELECT 1 FROM cards WHERE account_id = %s
            UNION ALL SELECT 1 FROM property_due WHERE account_id = %s
            UNION ALL SELECT 1 FROM remittances WHERE target_id = %s
            LIMIT 1
        """, (record_id,) * 8).fetchone():
            raise ValueError("Uma conta com registros vinculados precisa manter a moeda.")
        db.execute("UPDATE accounts SET name=%s, currency=%s, opening_cents=%s, is_reserve=%s WHERE id=%s",
                   (name, currency, opening, reserve_flag(payload, stored["is_reserve"]), record_id))
    elif resource == "budgets":
        values = budget_values(payload)
        category_id = stored["category_id"] if stored["category_key"] == values[3] else None
        if category_id is None:
            _, category_id = movement_category(db, {}, "expense", values[2], strict_legacy=True)
        db.execute("""UPDATE category_budgets SET month=%s, currency=%s, category=%s, category_key=%s,
                      limit_cents=%s, category_id=%s WHERE id=%s""", (*values, category_id, record_id))
    elif resource == "property-statements":
        name = text_field(payload, "property_name", 120)
        try:
            contract = date.fromisoformat(text_field(payload, "contract_on", 10))
            as_of = date.fromisoformat(text_field(payload, "as_of", 10))
            remaining = int(text_field(payload, "outstanding_installments", 7))
        except ValueError:
            raise ValueError("Check the dates and number of installments.") from None
        value, debt = cents(payload, "contract"), cents(payload, "outstanding")
        if contract > as_of or remaining < 0 or value <= 0 or debt < 0:
            raise ValueError("Confira as datas, parcelas e valores do extrato.")
        db.execute("""UPDATE property_statements SET property_name=%s, contract_on=%s, as_of=%s,
                      outstanding_installments=%s, contract_cents=%s, outstanding_cents=%s WHERE id=%s""",
                   (name, contract, as_of, remaining, value, debt, record_id))
    elif resource == "recurring-income":
        import recurring
        recurring.edit_series(db, stored, payload)
    return action
