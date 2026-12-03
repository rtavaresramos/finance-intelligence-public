"""Typed category catalog and additive migration from legacy labels."""

from collections import Counter
from unicodedata import normalize

from psycopg import sql

KINDS = {"expense", "income"}
RESERVED = {"transfer", "statement settlement"}
# Identifiers and predicates are fixed application data.
SOURCES = (
    ("movements", "s.kind", """s.kind IN ('expense', 'income')
        AND NOT EXISTS (SELECT 1 FROM card_payments p WHERE p.movement_id = s.id)
        AND NOT EXISTS (SELECT 1 FROM remittances r WHERE s.id IN (r.debit_id, r.credit_id))"""),
    ("recurring_income", "s.direction", "s.source_id IS NULL"),
    ("credit_plans", "'expense'", "TRUE"),
    ("card_charges", "'expense'", "TRUE"),
    ("card_recurring", "'expense'", "TRUE"),
    ("category_budgets", "'expense'", "TRUE"),
)


def name_key(name):
    return normalize("NFC", name.strip()).casefold()


def migrate_categories(db):
    db.execute("""
        CREATE TABLE IF NOT EXISTS categories (
            id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            kind text NOT NULL CHECK (kind IN ('expense', 'income')),
            name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
            name_key text NOT NULL,
            archived_at timestamptz,
            UNIQUE (kind, name_key)
        )
    """)
    db.execute("""
        ALTER TABLE categories
            ADD COLUMN IF NOT EXISTS cover_webp bytea,
            ADD COLUMN IF NOT EXISTS cover_version integer NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS cover_status text NOT NULL DEFAULT 'pending'
                CHECK (cover_status IN ('pending', 'ready', 'failed'))
    """)
    db.execute("""
        CREATE TABLE IF NOT EXISTS category_migration_issues (
            source_table text NOT NULL,
            source_id bigint NOT NULL,
            reason text NOT NULL,
            PRIMARY KEY (source_table, source_id)
        )
    """)
    db.execute("""
        CREATE OR REPLACE VIEW category_previous_names AS
        SELECT c.id, c.kind, a.details->'before'->>'name_key' AS name_key
        FROM finance_audit a JOIN categories c ON c.id = a.record_id
        WHERE a.action = 'category' AND a.details->'before'->>'kind' = c.kind
            AND a.details->'before'->>'name_key' <> c.name_key
    """)
    db.execute("ALTER TABLE category_budgets ADD COLUMN IF NOT EXISTS migrated_at timestamptz")
    db.execute("DELETE FROM category_migration_issues")
    categories = {(row["kind"], row["name_key"]): row["id"] for row in db.execute(
        "SELECT id, kind, name_key FROM categories").fetchall()}
    aliases = {}
    for row in db.execute("SELECT DISTINCT kind, name_key, id FROM category_previous_names"):
        aliases.setdefault((row["kind"], row["name_key"]), set()).add(row["id"])

    def candidates(identity):
        current = categories.get(identity)
        return aliases.get(identity, set()) | ({current} if current is not None else set())

    for table, kind, predicate in SOURCES:
        source = sql.Identifier(table)
        db.execute(sql.SQL("""
            ALTER TABLE {} ADD COLUMN IF NOT EXISTS category_id bigint REFERENCES categories
        """).format(source))
        budgets = table == "category_budgets"
        fields = sql.SQL(", s.month, s.currency") if budgets else sql.SQL("")
        selected = sql.SQL("s.migrated_at IS NULL") if budgets else sql.SQL("s.category_id IS NULL")
        rows = db.execute(sql.SQL("""
            SELECT s.id, s.category, s.category_id, {} AS kind {}
            FROM {} s
            WHERE s.category IS NOT NULL AND ({}) AND ({})
            ORDER BY s.id
        """).format(sql.SQL(kind), fields, source, sql.SQL(predicate), selected)).fetchall()
        if budgets:
            for row in rows:
                key = ("expense", name_key(row["category"]))
                matches = candidates(key)
                row["resolved_id"] = row["category_id"] or (next(iter(matches)) if len(matches) == 1 else None)
        budget_keys = Counter(budget_key(row) for row in rows) if budgets else Counter()
        for row in rows:
            name = normalize("NFC", row["category"].strip())
            key = name_key(name)
            identity = (row["kind"], key)
            matches = candidates(identity)
            reason = None
            if budgets and budget_keys[budget_key(row)] > 1:
                reason = "budget_collision"
            elif row["category_id"] is None:
                if key in RESERVED:
                    reason = "reserved_name"
                elif not 0 < len(name) <= 60 or row["kind"] not in KINDS:
                    reason = "invalid_assignment"
                elif len(matches) > 1:
                    reason = "ambiguous_name"
            if reason:
                db.execute("INSERT INTO category_migration_issues VALUES (%s, %s, %s)",
                           (table, row["id"], reason))
            if reason or row["category_id"] is not None:
                continue
            category_id = next(iter(matches)) if matches else None
            if category_id is None:
                category_id = db.execute("""
                    INSERT INTO categories (kind, name, name_key) VALUES (%s, %s, %s)
                    RETURNING id
                """, (row["kind"], name, key)).fetchone()["id"]
                categories[identity] = category_id
            db.execute(sql.SQL("""
                UPDATE {} SET category_id = %s WHERE id = %s AND category_id IS NULL
            """).format(source), (category_id, row["id"]))

    db.execute("UPDATE recurring_income SET category_id = NULL WHERE source_id IS NOT NULL AND category_id IS NOT NULL")
    migrate_automatic_categories(db)

    enforce_catalog_links(db)

def enforce_catalog_links(db):
    for table, check in (
        ("credit_plans", "category_id IS NOT NULL"),
        ("card_recurring", "category_id IS NOT NULL"),
        ("card_charges", "category IS NULL OR category_id IS NOT NULL"),
        ("recurring_income", "source_id IS NOT NULL OR category_id IS NOT NULL"),
    ):
        if db.execute("""
            SELECT 1 FROM pg_constraint WHERE conrelid = %s::regclass AND conname = 'catalog_assignment_required'
        """, (table,)).fetchone():
            continue
        db.execute(sql.SQL("LOCK TABLE {} IN SHARE ROW EXCLUSIVE MODE").format(sql.Identifier(table)))
        if not db.execute(sql.SQL("SELECT 1 FROM {} WHERE NOT ({}) LIMIT 1").format(
            sql.Identifier(table), sql.SQL(check),
        )).fetchone():
            db.execute(sql.SQL("ALTER TABLE {} ADD CONSTRAINT catalog_assignment_required CHECK ({})").format(
                sql.Identifier(table), sql.SQL(check),
            ))


def budget_key(row):
    return row["month"], row["currency"], row["resolved_id"] or name_key(row["category"])


CATEGORY_FIELDS = "id, kind, name, archived_at, cover_status, cover_version"


def list_categories(db):
    return db.execute(f"SELECT {CATEGORY_FIELDS} FROM categories ORDER BY kind, name_key, id").fetchall()


def movement_category(db, data, kind, label, stored=None, *, strict_legacy=False):
    if "category_id" in data:
        category_id = data["category_id"]
        if kind == "transfer" or type(category_id) is not int or not 0 < category_id < 2**63:
            raise ValueError("Select a valid category for the entry.")
        row = db.execute("""
            SELECT id, name, archived_at FROM categories
            WHERE id = %s AND kind = %s FOR SHARE
        """, (category_id, kind)).fetchone()
        if not row or (row["archived_at"] and (not stored or stored["category_id"] != category_id)):
            raise ValueError("Select an active category of the entry type.")
        return row["name"], row["id"]
    if kind == "transfer":
        return label, None
    key = name_key(label)
    if stored and stored["kind"] == kind and stored["category"] is not None and name_key(stored["category"]) == key:
        return label, stored["category_id"]
    if key in RESERVED and not strict_legacy:
        return label, None
    rows = db.execute("""
        SELECT id, name, archived_at FROM categories c
        WHERE c.kind = %s AND (c.name_key = %s OR EXISTS (
            SELECT FROM category_previous_names p WHERE p.id = c.id AND p.kind = c.kind AND p.name_key = %s
        ))
        ORDER BY (c.name_key = %s) DESC, c.id LIMIT 2 FOR SHARE
    """, (kind, key, key, key)).fetchall()
    if len(rows) > 1 or (strict_legacy and not rows):
        raise ValueError("Select an active and unambiguous category of the entry type in Categories.")
    row = rows[0] if rows else None
    if row and strict_legacy and row["archived_at"] and (not stored or stored["category_id"] != row["id"]):
        raise ValueError("Select an active category for the entry.")
    return (row["name"], row["id"]) if row else (label, None)


AUTOMATIC = {
    "property": ("expense", "Assets"),
    "remittance_fee": ("expense", "Fees"),
    "one_time_income": ("income", "Receipts"),
    "recurring_income": ("income", "Recurring income"),
}


def automatic_category(db, role):
    row = db.execute("""
        SELECT c.name, c.id FROM category_roles r JOIN categories c ON c.id = r.category_id WHERE r.role = %s
    """, (role,)).fetchone()
    if row:
        return row["name"], row["id"]
    kind, name = AUTOMATIC[role]
    category = db.execute("""
        INSERT INTO categories (kind, name, name_key) VALUES (%s, %s, %s)
        ON CONFLICT (kind, name_key) DO UPDATE SET name_key = EXCLUDED.name_key
        RETURNING id, name
    """, (kind, name, name_key(name))).fetchone()
    category_id = db.execute("""
        INSERT INTO category_roles (role, category_id) VALUES (%s, %s)
        ON CONFLICT (role) DO UPDATE SET role = EXCLUDED.role RETURNING category_id
    """, (role, category["id"])).fetchone()["category_id"]
    if category_id != category["id"]:
        return automatic_category(db, role)
    return category["name"], category_id


def migrate_automatic_categories(db):
    db.execute("""
        CREATE TABLE IF NOT EXISTS category_roles (
            role text PRIMARY KEY,
            category_id bigint NOT NULL REFERENCES categories
        )
    """)
    for role, tables in (
        ("property", ("property_due_payments", "property_cash_links")),
        ("remittance_fee", ("remittances",)),
    ):
        field = "fee_id" if role == "remittance_fee" else "movement_id"
        links = sql.SQL(" UNION ").join(sql.SQL("SELECT {} FROM {} WHERE {} IS NOT NULL").format(
            sql.Identifier(field), sql.Identifier(table), sql.Identifier(field)) for table in tables)
        has_links = db.execute(sql.SQL("SELECT EXISTS ({}) AS present").format(links)).fetchone()["present"]
        has_forecast = role == "property" and db.execute("SELECT 1 FROM property_due UNION ALL SELECT 1 FROM property_statements LIMIT 1").fetchone()
        if has_links or has_forecast:
            _, identity = automatic_category(db, role)
            db.execute(sql.SQL("""
                UPDATE movements SET category_id = %s
                WHERE id IN ({}) AND category = %s AND category_id IS DISTINCT FROM %s
            """).format(links), (identity, AUTOMATIC[role][1], identity))
    for role, once in (("one_time_income", True), ("recurring_income", False)):
        predicate = "direction = 'income' AND source_id IS NULL AND category_id IS NULL AND category IS NULL AND (frequency = 'once') = %s"
        if db.execute("SELECT 1 FROM recurring_income WHERE " + predicate + " LIMIT 1", (once,)).fetchone():
            _, identity = automatic_category(db, role)
            db.execute("UPDATE recurring_income SET category_id = %s WHERE " + predicate, (identity, once))


def category_values(data):
    kind = data.get("kind")
    if not isinstance(kind, str) or kind not in KINDS:
        raise ValueError("Choose Expense or Income.")
    raw_name = data.get("name")
    if not isinstance(raw_name, str):
        raise ValueError("Enter the category name.")
    name = normalize("NFC", raw_name.strip())
    key = name_key(name)
    if not 0 < len(name) <= 60 or "\0" in name:
        raise ValueError("Use a category name with 1 to 60 characters.")
    if key in RESERVED:
        raise ValueError("This name is reserved.")
    return kind, name, key


def create_category(db, data):
    row = db.execute(f"""
        INSERT INTO categories (kind, name, name_key) VALUES (%s, %s, %s)
        RETURNING {CATEGORY_FIELDS}
    """, category_values(data)).fetchone()
    category_audit(db, "saved", None, row)
    return row


def category_audit(db, outcome, before, after, *, source="manual"):
    from finance_audit import log

    def snapshot(row):
        if row is None:
            return None
        return {"kind": row["kind"], "name": row["name"], "name_key": name_key(row["name"]),
                "archived": row["archived_at"] is not None, "cover_version": row["cover_version"],
                "cover_status": row["cover_status"]}

    log(db, source, "category", outcome, record_id=(after or before)["id"],
        details={"before": snapshot(before), "after": snapshot(after)})


class CategoryInUse(ValueError):
    pass


def ensure_unused(db, row):
    # Serialize with legacy text writers during the reference check.
    db.execute(sql.SQL("LOCK TABLE {} IN SHARE MODE NOWAIT").format(
        sql.SQL(", ").join(sql.Identifier(table) for table, _, _ in SOURCES)))
    keys = {row["name_key"]}
    previous = db.execute("""
        SELECT DISTINCT details->'before'->>'name_key' AS name_key FROM finance_audit
        WHERE action = 'category' AND record_id = %s AND details->'before'->>'kind' = %s
    """, (row["id"], row["kind"])).fetchall()
    keys.update(item["name_key"] for item in previous)
    if db.execute("SELECT to_regclass('budget_limits') AS present").fetchone()["present"] and db.execute(
        "SELECT 1 FROM budget_limits WHERE category_id = %s", (row["id"],),
    ).fetchone():
        raise CategoryInUse("This category has financial links. You can archive it.")
    if db.execute("SELECT 1 FROM category_roles WHERE category_id = %s", (row["id"],)).fetchone():
        raise CategoryInUse("This category is used in automatic classifications. You can archive it.")
    for table, kind, predicate in SOURCES:
        rows = db.execute(sql.SQL("""
            SELECT s.category_id, s.category FROM {} s
            WHERE s.category_id = %s OR
                (s.category_id IS NULL AND s.category IS NOT NULL AND {} = %s AND ({}))
        """).format(sql.Identifier(table), sql.SQL(kind), sql.SQL(predicate)),
            (row["id"], row["kind"]))
        if any(item["category_id"] is not None or name_key(item["category"]) in keys for item in rows):
            raise CategoryInUse("This category has financial links. You can archive it.")


def change_category(db, record_id, data):
    before = db.execute(f"""
        SELECT {CATEGORY_FIELDS}, name_key FROM categories WHERE id = %s FOR UPDATE
    """, (record_id,)).fetchone()
    if before is None:
        raise LookupError("Category unavailable.")
    if data is None:
        ensure_unused(db, before)
        db.execute("DELETE FROM categories WHERE id = %s", (record_id,))
        category_audit(db, "deleted", before, None)
        return {"record_id": record_id}

    kind, name, key = category_values({
        "kind": data.get("kind", before["kind"]),
        "name": data.get("name", before["name"]),
    })
    archived = data.get("archived", before["archived_at"] is not None)
    if type(archived) is not bool:
        raise ValueError("Enter a valid archive state.")
    if kind != before["kind"]:
        ensure_unused(db, before)
    after = db.execute(f"""
        UPDATE categories SET kind = %s, name = %s, name_key = %s,
            archived_at = CASE WHEN %s THEN COALESCE(archived_at, now()) END
        WHERE id = %s RETURNING {CATEGORY_FIELDS}
    """, (kind, name, key, archived, record_id)).fetchone()
    if any(before[field] != after[field] for field in ("name", "kind", "archived_at")):
        category_audit(db, "updated", before, after)
    return after
