from datetime import date, datetime
from urllib.parse import parse_qs, urlsplit
from zoneinfo import ZoneInfo

import psycopg
from psycopg.rows import dict_row

from cards import snapshot as card_snapshot
from credit import plans
from property_flows import property_schedule, remittance_list
from recurring import agenda
from budget_limits import snapshot as budget_snapshot


def read_data(handler):
    scope = parse_qs(urlsplit(handler.path).query).get("scope", ["report"])[0]
    try:
        with psycopg.connect(row_factory=dict_row, connect_timeout=3) as db:
            db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            accounts = db.execute("SELECT * FROM accounts ORDER BY id").fetchall()
            movements = db.execute("""
                SELECT m.*, r.id AS remittance_id FROM movements m
                LEFT JOIN remittances r ON m.id IN (r.debit_id, r.credit_id)
                ORDER BY m.occurred_on DESC,m.id DESC
            """).fetchall() if scope == "report" else []
            today = datetime.now(ZoneInfo("Europe/Berlin")).date()
            property_due = property_schedule(db, today) if scope in ("report", "agenda", "accounts", "movements", "property") else []
            remittances = remittance_list(db) if scope == "accounts" else []
            if scope == "accounts":
                deltas = db.execute("""
                    SELECT account_id, SUM(delta) AS amount FROM (
                        SELECT account_id, CASE WHEN kind = 'income' THEN cents ELSE -cents END AS delta
                        FROM movements WHERE occurred_on <= %s
                        UNION ALL
                        SELECT target_id, cents FROM movements
                        WHERE kind = 'transfer' AND occurred_on <= %s
                    ) changes GROUP BY account_id
                """, (today, today)).fetchall()
                by_account = {row["account_id"]: row["amount"] for row in deltas}
                for account in accounts:
                    account["balance_cents"] = account["opening_cents"] + by_account.get(account["id"], 0)
            forecast = agenda(db) if scope in ("report", "movements", "agenda") else []
            credit_plans = plans(db) if scope in ("report", "movements", "credit") else []
            cards = card_snapshot(db)
            budgets = db.execute("SELECT * FROM category_budgets WHERE migrated_at IS NULL ORDER BY category_key, currency").fetchall() if scope == "report" else []
            budget_rules = budget_snapshot(db)["rules"] if scope == "report" else []
            category_names = {row["id"]: row["name"] for row in db.execute(
                "SELECT id, name FROM categories").fetchall()} if scope == "report" else {}
            expense_categories = db.execute(
                "SELECT id, name FROM categories WHERE kind = 'expense' AND archived_at IS NULL ORDER BY name"
            ).fetchall() if scope == "report" else []
            automatic_categories = {row["role"]: row["category_id"] for row in db.execute(
                "SELECT role, category_id FROM category_roles").fetchall()} if scope == "report" else {}
        handler.json(200, {"automatic_categories": automatic_categories, "accounts": accounts, "movements": movements, "category_names": category_names, "expense_categories": expense_categories, "budgets": budgets, "budget_rules": budget_rules, "forecast": forecast, "credit_plans": credit_plans, "cards": cards, "property_due": property_due, "remittances": remittances})
    except psycopg.Error:
        handler.json(503, {"error": "Database unavailable. Check that PostgreSQL is running."})


def list_movements(handler):
    query = parse_qs(urlsplit(handler.path).query)
    def value(key, default=""):
        return query.get(key, [default])[0]

    try:
        start = date.fromisoformat(value("start")) if value("start") else None
        end = date.fromisoformat(value("end")) if value("end") else None
        filters, parameters = [], []
        for condition, parameter in (
            ("m.occurred_on >= %s", start),
            ("m.occurred_on <= %s", end),
            ("a.currency = %s", value("currency")),
        ):
            if parameter:
                filters.append(condition)
                parameters.append(parameter)
        if value("before"):
            before_date, before_id = value("before").split("/", 1)
            before_id = int(before_id)
            if not 0 < before_id < 2**63:
                raise ValueError
            filters.append("(m.occurred_on, m.id) < (%s, %s)")
            parameters.extend((date.fromisoformat(before_date), before_id))
        if value("transfers") == "false":
            filters.append("m.kind <> 'transfer' AND r.id IS NULL")
        if value("search"):
            filters.append("""(strpos(lower(m.description), %s) > 0 OR strpos(lower(CASE WHEN r.id IS NULL THEN COALESCE(c.name, m.category) ELSE 'Transfer' END), %s) > 0
                               OR strpos(lower(a.name), %s) > 0
                               OR (a.currency = t.currency AND strpos(lower(t.name), %s) > 0))""")
            parameters.extend([value("search").lower()] * 4)
        where = " WHERE " + " AND ".join(filters) if filters else ""
        with psycopg.connect(row_factory=dict_row, connect_timeout=3) as db:
            rows = db.execute(
                """SELECT m.*, COALESCE(c.name, m.category) AS category, r.id AS remittance_id FROM movements m
                   LEFT JOIN remittances r ON m.id IN (r.debit_id,r.credit_id)
                   LEFT JOIN categories c ON c.id = m.category_id
                   JOIN accounts a ON a.id = m.account_id
                   LEFT JOIN accounts t ON t.id = m.target_id""" + where +
                " ORDER BY m.occurred_on DESC, m.id DESC LIMIT 26",
                parameters,
            ).fetchall()
        handler.json(200, {"items": rows[:25], "has_more": len(rows) > 25})
    except ValueError:
        handler.json(400, {"error": "Invalid filters or transactions page."})
    except psycopg.Error:
        handler.json(503, {"error": "Could not query transactions."})


def assistant_data(db):
    accounts = db.execute("SELECT id, name, currency FROM accounts ORDER BY id").fetchall()
    cards = db.execute("""
        SELECT c.id, c.name, a.currency FROM cards c
        JOIN accounts a ON a.id = c.account_id ORDER BY c.id
    """).fetchall()
    categories = db.execute("""
        SELECT kind, name FROM categories WHERE archived_at IS NULL ORDER BY kind, name_key
    """).fetchall()
    return accounts, agenda(db), cards, categories
