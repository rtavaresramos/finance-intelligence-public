"""Explicit resolution of category migration exceptions."""

from psycopg import sql
from psycopg.types.json import Jsonb

from category_catalog import SOURCES, movement_category

ENDPOINT = "/api/category-catalog/migration-issues"
SOURCE_TYPES = {table: kind for table, kind, _ in SOURCES}


def issues(db):
    records = []
    for table, kind in SOURCE_TYPES.items():
        details = ", s.month, s.currency, s.limit_cents" if table == "category_budgets" else ""
        records.extend(db.execute(sql.SQL("""
            SELECT i.source_table, i.source_id, i.reason, s.category, {} AS kind {}
            FROM category_migration_issues i JOIN {} s ON s.id = i.source_id
            WHERE i.source_table = %s ORDER BY i.source_id
        """).format(sql.SQL(kind), sql.SQL(details), sql.Identifier(table)), (table,)).fetchall())
    return records


def resolve(db, payload):
    table, record_id = payload.get("source_table"), payload.get("source_id")
    if not isinstance(table, str) or table not in SOURCE_TYPES or type(record_id) is not int or not 0 < record_id < 2**63:
        raise ValueError("Select a valid pending item.")
    prior = db.execute(sql.SQL("""
        SELECT s.*, i.reason, {} AS assignment_kind FROM {} s
        JOIN category_migration_issues i ON i.source_table = %s AND i.source_id = s.id
        WHERE s.id = %s FOR UPDATE OF s, i
    """).format(sql.SQL(SOURCE_TYPES[table]), sql.Identifier(table)), (table, record_id)).fetchone()
    if not prior:
        raise LookupError("This pending item was already resolved or is unavailable.")

    historic_only = payload.get("history_only") is True
    if historic_only and table != "category_budgets":
        raise ValueError("The keep-in-history-only option applies to legacy limits.")
    category_id = None
    if not historic_only:
        _, category_id = movement_category(db, {"category_id": payload.get("category_id")}, prior["assignment_kind"], None)
    if table == "category_budgets":
        if category_id is not None:
            db.execute("""
                INSERT INTO budget_limits (category_id, currency, month, source, limit_cents)
                VALUES (%s, %s, %s, 'recurring', %s)
            """, (category_id, prior["currency"], prior["month"], prior["limit_cents"]))
        db.execute("""
            UPDATE category_budgets SET category_id = COALESCE(%s, category_id), migrated_at = now() WHERE id = %s
        """, (category_id, record_id))
    else:
        db.execute(sql.SQL("UPDATE {} SET category_id = %s WHERE id = %s").format(sql.Identifier(table)),
                   (category_id, record_id))
    db.execute("DELETE FROM category_migration_issues WHERE source_table = %s AND source_id = %s", (table, record_id))
    details = {
        "source_table": table, "source_id": record_id, "reason": prior["reason"],
        "category": prior["category"], "previous_category_id": prior["category_id"],
        "category_id": category_id, "history_only": historic_only,
    }
    if table == "category_budgets":
        details.update(month=prior["month"].isoformat(), currency=prior["currency"], limit_cents=prior["limit_cents"])
    db.execute("""
        INSERT INTO finance_audit (source, action, outcome, record_id, details)
        VALUES ('manual', 'category', 'updated', %s, %s)
    """, (category_id, Jsonb({"migration": details})))
    return {"source_table": table, "source_id": record_id}
