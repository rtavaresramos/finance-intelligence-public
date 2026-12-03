from datetime import date
from decimal import Decimal, InvalidOperation

from finance import assign_automatic_movement, cents, create_movement, text_field
from category_catalog import automatic_category


def positive_decimal(value, maximum, decimals):
    try:
        number = Decimal(str(value).replace(",", "."))
        if number.is_finite() and 0 < number <= maximum and number == round(number, decimals):
            return number
    except (InvalidOperation, ValueError):
        pass
    raise ValueError("Confira o valor decimal informado.")


def identifier(value):
    try:
        result = int(value)
        if 0 < result < 2**63:
            return result
    except (ValueError, TypeError, OverflowError):
        pass
    raise ValueError("Select a valid record.")


def day(data, key):
    try:
        return date.fromisoformat(data.get(key, ""))
    except (ValueError, TypeError):
        raise ValueError("Confira a data informada.") from None


def actual_day(data, key, today):
    result = day(data, key)
    if result > today:
        raise ValueError("Use an effective date up to today.")
    return result


def account(db, value):
    row = db.execute("SELECT * FROM accounts WHERE id=%s FOR UPDATE", (identifier(value),)).fetchone()
    if not row:
        raise LookupError("Account unavailable.")
    return row


def available_movement(db, value, account_id, kind):
    row = db.execute("SELECT * FROM movements WHERE id=%s FOR UPDATE", (identifier(value),)).fetchone()
    if not row or (row["account_id"], row["kind"]) != (account_id, kind):
        raise ValueError("Check the entry type and account.")
    if db.execute("""
        SELECT 1 FROM property_cash_links WHERE movement_id=%s
        UNION ALL SELECT 1 FROM property_due_payments WHERE movement_id=%s
        UNION ALL SELECT 1 FROM card_payments WHERE movement_id=%s
        UNION ALL SELECT 1 FROM credit_installments WHERE movement_id=%s
        UNION ALL SELECT 1 FROM recurring_receipts WHERE movement_id=%s
        UNION ALL SELECT 1 FROM remittances WHERE %s IN (debit_id, credit_id, fee_id) LIMIT 1
    """, (row["id"],) * 6).fetchone():
        raise ValueError("The entry is already linked.")
    return row


def new_movement(db, account_id, occurred, amount, description, category, kind="expense", check_duplicate=True):
    if check_duplicate and db.execute("""
        SELECT 1 FROM movements WHERE account_id=%s AND occurred_on=%s AND cents=%s AND kind=%s
    """, (account_id, occurred, amount, kind)).fetchone():
        raise ValueError("There is an entry with the same account, date, and amount. Link it by ID.")
    draft = dict(account_id=account_id, occurred_on=occurred.isoformat(),
                 amount=f"{amount // 100}.{amount % 100:02}", kind=kind, category=category, description=description)
    role = {"Assets": "property", "Fees": "remittance_fee"}.get(category)
    if role:
        _, draft["category_id"] = automatic_category(db, role)
        return create_movement(db, draft, inherited_category={"category_id": draft["category_id"]})
    return create_movement(db, draft)


def property_key(db, data):
    row = db.execute("""
        SELECT lower(btrim(property_name)) AS property_key, contract_on
        FROM property_statements WHERE id=%s FOR UPDATE
    """, (identifier(data.get("statement_id")),)).fetchone()
    if not row:
        raise LookupError("Statement unavailable.")
    return row["property_key"], row["contract_on"]


def property_schedule(db, today):
    return db.execute("""
        WITH progress AS (
            SELECT d.*, a.name AS account_name, a.currency,
                   GREATEST(COALESCE(scheduled.cents, 0), COALESCE(m.cents, 0))::bigint AS paid_cents,
                   GREATEST(scheduled.paid_on, m.occurred_on) AS paid_on,
                   m.id AS confirmed_movement
            FROM property_due d JOIN accounts a ON a.id=d.account_id
            LEFT JOIN property_cash_links l USING (property_key, contract_on, installment_group, installment_number)
            LEFT JOIN movements m ON m.id=l.movement_id
            LEFT JOIN LATERAL (
                SELECT SUM(payment.cents) AS cents, MAX(payment.occurred_on) AS paid_on
                FROM property_due_payments p JOIN movements payment ON payment.id=p.movement_id
                WHERE p.due_id=d.id
            ) scheduled ON true
        )
        SELECT progress.*,
               CASE WHEN plan.origin_id IS NOT NULL THEN jsonb_build_object(
                 'origin_id', plan.origin_id, 'intermediary_id', plan.intermediary_id,
                 'euro_cents', plan.euro_cents, 'reference_rate', plan.reference_rate,
                 'reference_on', plan.reference_on, 'lead_days', plan.lead_days,
                 'debit_on', debit.occurred_on, 'debit_cents', debit.cents,
                 'credited', r.credit_id IS NOT NULL, 'credit_cents', credit.cents,
                 'funded', EXISTS (
                     SELECT 1 FROM movements t WHERE t.kind='transfer'
                       AND t.account_id=plan.origin_id AND t.target_id=plan.intermediary_id
                       AND t.cents=plan.euro_cents AND t.occurred_on <= %s
                       AND t.occurred_on >= date_trunc('month', progress.due_on - plan.lead_days)
                       AND t.occurred_on < date_trunc('month', progress.due_on - plan.lead_days) + interval '1 month'
                 )
               ) END AS remittance_plan,
               CASE WHEN expected_cents IS NOT NULL THEN GREATEST(expected_cents-paid_cents,0) END AS remaining_cents,
               (confirmed_movement IS NOT NULL OR (CASE WHEN expected_cents IS NULL THEN paid_cents>0
                    ELSE paid_cents>=expected_cents END)) AS complete,
               CASE WHEN progress.due_on<%s THEN 'Vencida' ELSE 'Prevista' END AS due_status
        FROM progress LEFT JOIN property_remittance_plans plan
          ON (plan.property_key,plan.contract_on,plan.installment_group) =
             (progress.property_key,progress.contract_on,progress.installment_group)
          AND progress.due_on >= plan.starts_on
        LEFT JOIN remittances r ON r.property_due_id=progress.id
        LEFT JOIN movements debit ON debit.id=r.debit_id
        LEFT JOIN movements credit ON credit.id=r.credit_id
        ORDER BY progress.due_on, progress.id
    """, (today, today)).fetchall()


def save_property_due(db, data, today):
    automatic_category(db, "property")
    key = property_key(db, data)
    paying = account(db, data.get("account_id"))
    group, number = identifier(data.get("group")), identifier(data.get("number"))
    if paying["currency"] != "BRL" or max(group, number) >= 2**31:
        raise ValueError("Select a BRL account and enter the installment group and number.")
    expected = cents(data, "amount") if data.get("amount") else None
    if expected is not None and expected <= 0:
        raise ValueError("Informe um valor positivo.")
    due_on = day(data, "due_on")
    if due_on < key[1]:
        raise ValueError("O vencimento precisa ser a partir da data do contrato.")
    saved = db.execute("""
        INSERT INTO property_due (property_key,contract_on,installment_group,installment_number,due_on,expected_cents,account_id)
        VALUES (%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT (property_key,contract_on,installment_group,installment_number) DO NOTHING
        RETURNING id
    """, (*key, group, number, due_on, expected, paying["id"])).fetchone()
    if not saved:
        raise ValueError("This due date is already registered.")
    return saved["id"]


def change_property_due(db, data, today, reserve=False, update_estimate=False):
    due_id = identifier(data.get("id"))
    db.execute("LOCK TABLE property_cash_links IN SHARE ROW EXCLUSIVE MODE")
    db.execute("SELECT id FROM property_due WHERE id=%s FOR UPDATE", (due_id,))
    row = next((row for row in property_schedule(db, today) if row["id"] == due_id), None)
    if not row:
        raise LookupError("Due date unavailable.")
    if row["complete"]:
        raise ValueError("This installment is already paid at the bank.")
    if update_estimate:
        value = cents(data, "amount")
        if value <= row["paid_cents"]:
            raise ValueError("The estimate must be greater than the total already paid.")
        db.execute("""
            UPDATE property_due SET expected_cents=%s, estimate_as_of=%s,
                reserved_cents=LEAST(reserved_cents,%s) WHERE id=%s
        """, (value, today, value-row["paid_cents"], due_id))
        return due_id
    if reserve:
        value = cents(data, "amount")
        if value < 0 or (row["expected_cents"] is not None and value > row["remaining_cents"]):
            raise ValueError("A reserva deve ficar entre zero e o valor ainda pendente.")
        db.execute("UPDATE property_due SET reserved_cents=%s WHERE id=%s", (value, due_id))
        return due_id
    if data.get("movement_id"):
        movement = available_movement(db, data["movement_id"], row["account_id"], "expense")
        movement_id, amount, occurred = movement["id"], movement["cents"], movement["occurred_on"]
    else:
        amount = cents(data, "amount")
        occurred = actual_day(data, "occurred_on", today)
        if amount <= 0:
            raise ValueError("Informe um valor positivo.")
        movement_id = new_movement(db, row["account_id"], occurred, amount,
            f"Property · installment {row['installment_number']}", "Assets")
    if occurred > today:
        raise ValueError("Use a debit already made.")
    assign_automatic_movement(db, movement_id, "property")
    db.execute("INSERT INTO property_due_payments VALUES (%s,%s)", (due_id, movement_id))
    db.execute("UPDATE property_due SET reserved_cents=GREATEST(0,reserved_cents-%s) WHERE id=%s", (amount, due_id))
    return due_id


def save_valuation(db, data, today):
    key = property_key(db, data)
    value = cents(data, "amount")
    if value <= 0:
        raise ValueError("Enter a positive valuation.")
    db.execute("""
        INSERT INTO property_valuations (property_key,contract_on,valued_on,value_cents,source,share_percent)
        VALUES (%s,%s,%s,%s,%s,%s)
        ON CONFLICT (property_key,contract_on,valued_on)
        DO UPDATE SET value_cents=EXCLUDED.value_cents, source=EXCLUDED.source,
            share_percent=EXCLUDED.share_percent
    """, (*key, actual_day(data, "valued_on", today), value, text_field(data, "source", 160),
          positive_decimal(data.get("share_percent", 100), 100, 3)))
    return identifier(data["statement_id"])


def save_components(db, data, today):
    key = property_key(db, data)
    group, number = identifier(data.get("group")), identifier(data.get("number"))
    if max(group, number) >= 2**31:
        raise ValueError("Confira a parcela.")
    statement_id = identifier(data["statement_id"])
    payment = db.execute("""
        SELECT paid_cents FROM property_payments WHERE statement_id=%s
            AND installment_group=%s AND installment_number=%s FOR UPDATE
    """, (statement_id, group, number)).fetchone()
    if not payment:
        raise LookupError("Installment settlement unavailable.")
    values = tuple(cents(data, name) for name in ("principal", "interest", "charges"))
    if min(values) < 0 or sum(values) != payment["paid_cents"]:
        raise ValueError("Principal, juros e encargos devem somar o valor baixado no extrato.")
    db.execute("""
        INSERT INTO property_payment_components VALUES (%s,%s,%s,%s,%s,%s,%s)
        ON CONFLICT (property_key,contract_on,installment_group,installment_number)
        DO UPDATE SET principal_cents=EXCLUDED.principal_cents, interest_cents=EXCLUDED.interest_cents,
            charges_cents=EXCLUDED.charges_cents
    """, (*key, group, number, *values))
    return statement_id


def remittance_list(db):
    return db.execute("""
        SELECT r.*, d.cents AS debit_cents, d.occurred_on AS debit_on, a.name AS origin,
            a.currency AS origin_currency, b.name AS destination, b.currency AS destination_currency,
            c.cents AS credit_cents, c.occurred_on AS credit_on, f.cents AS fee_cents, f.occurred_on AS fee_on
        FROM remittances r JOIN movements d ON d.id=r.debit_id
        JOIN accounts a ON a.id=d.account_id JOIN accounts b ON b.id=r.target_id
        LEFT JOIN movements c ON c.id=r.credit_id LEFT JOIN movements f ON f.id=r.fee_id
        ORDER BY d.occurred_on DESC, r.id DESC
    """).fetchall()


def save_remittance(db, data, today, receive=False):
    db.execute("LOCK TABLE remittances IN SHARE ROW EXCLUSIVE MODE")
    if receive:
        item = db.execute("""
            SELECT r.*, d.occurred_on FROM remittances r JOIN movements d ON d.id=r.debit_id
            WHERE r.id=%s FOR UPDATE OF r
        """, (identifier(data.get("id")),)).fetchone()
        if not item:
            raise LookupError("Remittance unavailable.")
        if item["credit_id"]:
            return item["id"]
        target = account(db, item["target_id"])
        occurred = actual_day(data, "occurred_on", today)
        amount = cents(data, "amount")
        if amount <= 0 or occurred < item["occurred_on"]:
            raise ValueError("Check the amount and date of the credit against the outflow.")
        if data.get("movement_id"):
            credit = available_movement(db, data["movement_id"], target["id"], "income")
            if (credit["cents"], credit["occurred_on"]) != (amount, occurred):
                raise ValueError("Date and amount must match the selected credit.")
            credit_id = credit["id"]
        else:
            credit_id = new_movement(db, target["id"], occurred, amount, "Remittance credit", "Transfer", "income")
        quote = positive_decimal(data["quoted_rate"], 999999, 8) if data.get("quoted_rate") else None
        db.execute("UPDATE remittances SET credit_id=%s, quoted_rate=%s WHERE id=%s", (credit_id, quote, item["id"]))
        return item["id"]

    reference = text_field(data, "reference", 120)
    source = text_field(data, "source", 120)
    if db.execute("SELECT 1 FROM remittances WHERE reference=%s", (reference,)).fetchone():
        raise ValueError("This reference is already registered. Open the existing remittance.")
    origin = account(db, data.get("account_id"))
    target = account(db, data.get("target_id"))
    if (origin["currency"], target["currency"]) != ("EUR", "BRL"):
        raise ValueError("Selecione uma conta de origem em EUR e destino em BRL.")
    due_id = identifier(data["property_due_id"]) if data.get("property_due_id") not in (None, "", "none") else None
    if due_id is not None:
        due = db.execute("""
            SELECT d.account_id, p.intermediary_id
            FROM property_due d JOIN property_remittance_plans p USING (property_key, contract_on, installment_group)
            WHERE d.id=%s AND d.due_on >= p.starts_on
        """, (due_id,)).fetchone()
        if not due or (due["account_id"], due["intermediary_id"]) != (target["id"], origin["id"]):
            raise ValueError("Selecione a origem e o destino da remessa prevista para esta parcela.")
        if db.execute("SELECT 1 FROM remittances WHERE property_due_id=%s", (due_id,)).fetchone():
            raise ValueError("A remittance is already linked to this installment.")
    occurred = actual_day(data, "occurred_on", today)
    amount, fee = cents(data, "amount"), cents(data, "fee")
    separate_fee = data.get("fee_id")
    if fee < 0 or (not separate_fee and amount <= fee) or amount <= 0:
        raise ValueError("O valor debitado deve ser maior que a tarifa.")
    principal = amount if separate_fee else amount - fee
    if data.get("movement_id"):
        debit = available_movement(db, data["movement_id"], origin["id"], "expense")
        if (debit["cents"], debit["occurred_on"]) != (amount, occurred):
            raise ValueError("Date and amount must match the selected debit.")
        debit_id = debit["id"]
        db.execute("UPDATE movements SET cents=%s WHERE id=%s", (principal, debit_id))
    else:
        if db.execute("""SELECT 1 FROM movements WHERE account_id=%s AND occurred_on=%s
                         AND cents=%s AND kind='expense'""", (origin["id"], occurred, amount)).fetchone():
            raise ValueError("There is already a debit for the total amount. Link it by ID.")
        debit_id = new_movement(db, origin["id"], occurred, principal, "Remittance debit", "Transfer")
    if separate_fee:
        fee_row = available_movement(db, separate_fee, origin["id"], "expense")
        if fee_row["id"] == debit_id or fee_row["cents"] != fee or fee_row["occurred_on"] > today:
            raise ValueError("The separate fee must be a distinct debit with the informed amount.")
        fee_id = fee_row["id"]
        assign_automatic_movement(db, fee_id, "remittance_fee")
    else:
        fee_id = new_movement(db, origin["id"], occurred, fee, "Tarifa de remessa", "Tarifas", check_duplicate=False) if fee else None
    return db.execute("""
        INSERT INTO remittances (reference,source,target_id,debit_id,fee_id,property_due_id)
        VALUES (%s,%s,%s,%s,%s,%s) RETURNING id
    """, (reference, source, target["id"], debit_id, fee_id, due_id)).fetchone()["id"]
