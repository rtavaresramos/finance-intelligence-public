"""Monthly expense budget overrides and effective-dated recurring limits."""

from datetime import date, datetime
from zoneinfo import ZoneInfo

import psycopg
from psycopg.rows import dict_row

from category_routes import read_payload
from finance import cents
from finance_audit import log
from recurring import number

ENDPOINT = "/api/budget-limits"
CURRENCIES = ("EUR", "BRL", "USD", "GBP", "CHF")


def migrate_budget_limits(db):
    db.execute("""
        CREATE TABLE IF NOT EXISTS budget_limits (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            category_id bigint NOT NULL REFERENCES categories,
            currency text NOT NULL CHECK (currency IN ('EUR','BRL','USD','GBP','CHF')),
            month date NOT NULL CHECK (extract(day FROM month) = 1),
            source text NOT NULL CHECK (source IN ('one_off','recurring')),
            limit_cents bigint CHECK (limit_cents > 0),
            CHECK (source = 'recurring' OR limit_cents IS NOT NULL),
            UNIQUE (category_id, currency, month, source)
        );
        ALTER TABLE category_budgets ADD COLUMN IF NOT EXISTS migrated_at timestamptz;
        INSERT INTO category_migration_issues (source_table, source_id, reason)
        SELECT 'category_budgets', b.id, 'budget_schedule_collision'
        FROM category_budgets b JOIN budget_limits r
          ON (r.category_id, r.currency, r.month) = (b.category_id, b.currency, b.month)
        WHERE b.migrated_at IS NULL AND r.source = 'recurring'
        ON CONFLICT DO NOTHING;
        WITH inserted AS (
            INSERT INTO budget_limits (category_id, currency, month, source, limit_cents)
            SELECT b.category_id, b.currency, b.month, 'recurring', b.limit_cents
            FROM category_budgets b
            WHERE b.category_id IS NOT NULL AND b.migrated_at IS NULL AND NOT EXISTS (
                SELECT FROM category_migration_issues i WHERE i.source_table = 'category_budgets' AND i.source_id = b.id
            )
            RETURNING category_id, currency, month
        )
        UPDATE category_budgets b SET migrated_at = now()
        FROM inserted r WHERE (r.category_id, r.currency, r.month) = (b.category_id, b.currency, b.month);
    """)


def snapshot(db):
    rows = db.execute("""
        SELECT b.*, c.name AS category, c.name_key AS category_key FROM budget_limits b
        JOIN categories c ON c.id = b.category_id ORDER BY b.month, b.id
    """).fetchall()
    conflicts = db.execute("""
        SELECT b.id, b.category, b.month, b.currency, b.limit_cents, i.reason
        FROM category_budgets b JOIN category_migration_issues i
          ON i.source_table = 'category_budgets' AND i.source_id = b.id
        ORDER BY b.month, b.id
    """).fetchall()
    return {"rules": rows, "conflicts": conflicts}


def month_start(raw):
    try:
        month = date.fromisoformat(raw + "-01")
    except (ValueError, TypeError):
        raise ValueError("Enter the month in YYYY-MM format.") from None
    if month.isoformat()[:7] != raw:
        raise ValueError("Enter the month in YYYY-MM format.")
    return month


def audit(db, outcome, before, after):
    def entry(row):
        return {**row, "month": row["month"].isoformat()} if row else None
    log(db, "manual", "budget", outcome, record_id=(after or before)["id"],
        details={"before": entry(before), "after": entry(after)})


class BudgetConflict(Exception):
    pass


def change(db, draft):
    operation = draft.get("operation")
    if operation not in ("one_off", "recurring", "end", "remove_one_off", "cancel_change"):
        raise ValueError("Select a budget action.")
    category_id = number(draft.get("category_id"))
    currency = draft.get("currency")
    if currency not in CURRENCIES:
        raise ValueError("Select a valid currency.")
    month = month_start(draft.get("month"))
    current_month = datetime.now(ZoneInfo("Europe/Berlin")).date().replace(day=1)
    source = "one_off" if operation in ("one_off", "remove_one_off") else "recurring"
    if source == "recurring" and month < current_month:
        raise ValueError("Choose the current or a future month.")
    category = db.execute("SELECT * FROM categories WHERE id = %s FOR UPDATE", (category_id,)).fetchone()
    if not category or category["kind"] != "expense":
        raise ValueError("Selecione uma categoria de despesa.")
    key = category_id, currency, month, source
    before = db.execute("""
        SELECT * FROM budget_limits WHERE (category_id, currency, month, source) = (%s,%s,%s,%s)
    """, key).fetchone()
    if operation in ("remove_one_off", "cancel_change"):
        if not before or (operation == "cancel_change" and before["limit_cents"] is None):
            raise LookupError("Limit or adjustment unavailable.")
        db.execute("DELETE FROM budget_limits WHERE id = %s", (before["id"],))
        audit(db, "deleted", before, None)
        return before["id"]
    if operation == "end":
        running = db.execute("""
            SELECT limit_cents FROM budget_limits
            WHERE category_id = %s AND currency = %s AND source = 'recurring' AND month <= %s
            ORDER BY month DESC LIMIT 1
        """, key[:3]).fetchone()
        removed = db.execute("""
            DELETE FROM budget_limits WHERE category_id = %s AND currency = %s
              AND source = 'recurring' AND month > %s RETURNING *
        """, key[:3]).fetchall()
        if not (running and running["limit_cents"]) and not any(row["limit_cents"] for row in removed):
            raise ValueError("There is no recurring budget in effect or scheduled from the chosen month.")
        for row in removed:
            audit(db, "deleted", row, None)
        limit = None
    else:
        limit = cents(draft, "amount")
        if limit <= 0:
            raise ValueError("Informe um limite mensal maior que zero.")
        if before and draft.get("replace_id") != before["id"]:
            raise BudgetConflict("A limit already exists for this category, type, month, and currency. Open that limit to edit.")
        if not before and draft.get("replace_id") is not None:
            raise BudgetConflict("The limit changed. Reopen the budget and try again.")
    after = db.execute("""
        INSERT INTO budget_limits (category_id, currency, month, source, limit_cents)
        VALUES (%s,%s,%s,%s,%s)
        ON CONFLICT (category_id, currency, month, source)
        DO UPDATE SET limit_cents = EXCLUDED.limit_cents RETURNING *
    """, (*key, limit)).fetchone()
    audit(db, "updated" if before else "saved", before, after)
    return after["id"]


def handle_request(handler, method, path):
    if path != ENDPOINT:
        return False
    try:
        if method == "POST" and handler.headers.get_content_type() != "application/json":
            handler.json(415, {"error": "Envie dados em JSON."})
            return True
        with psycopg.connect(row_factory=dict_row, connect_timeout=3) as db:
            if method == "GET":
                result = snapshot(db)
            else:
                result = {"record_id": change(db, read_payload(handler))}
        handler.json(200, result)
    except ValueError as error:
        handler.json(400, {"error": str(error)})
    except LookupError as error:
        handler.json(404, {"error": str(error)})
    except (BudgetConflict, psycopg.errors.UniqueViolation) as error:
        handler.json(409, {"error": str(error)})
    except psycopg.Error:
        handler.json(503, {"error": "Could not access budgets."})
    return True
