"""Persistence and queries for the financial audit history."""

from psycopg.types.json import Jsonb

import cards
import recurring


def save_exchange(db, exchange):
    return db.execute(
        "INSERT INTO assistant_exchanges (model, messages, response) VALUES (%s, %s, %s) RETURNING id",
        (exchange["model"], Jsonb(exchange["messages"]),
         Jsonb(exchange["response"]) if exchange["response"] is not None else None),
    ).fetchone()["id"]


def log(db, source, action, outcome, proposal_id=None, record_id=None, exchange_id=None, details=None):
    db.execute(
        """INSERT INTO finance_audit (source, action, outcome, proposal_id, record_id, exchange_id, details)
           VALUES (%s, %s, %s, %s, %s, %s, %s)""",
        (source, action, outcome, proposal_id, record_id, exchange_id,
         Jsonb(details) if details is not None else None),
    )


def list_logs(db, before, query):
    allowed = {
        "source": {"manual", "assistant", "system"},
        "action": {"account", "movement", "budget", "category", "property", "chat", "credit_plan", "credit_update", "credit_payment", "credit_cancel", *cards.WRITES, *recurring.ACTIONS},
        "outcome": {"pending", "confirmed", "cancelled", "failed", "saved", "answered", "updated", "deleted"},
    }
    filters = {}
    for field, options in allowed.items():
        if field in query:
            value, = query[field]
            if value not in options:
                raise ValueError("Invalid filter.")
            filters[field] = value
    start, end = (recurring.day(query[field][0]) if field in query else None for field in ("start", "end"))
    if start and end and start > end:
        raise ValueError("Invalid period.")
    rows = db.execute(
        """SELECT id, occurred_at, source, action, outcome, proposal_id, record_id, details,
             exchange_id IS NOT NULL OR EXISTS (
               SELECT 1 FROM finance_audit AS original
               WHERE original.proposal_id = event.proposal_id AND original.exchange_id IS NOT NULL
             ) AS has_exchange
           FROM finance_audit AS event
           WHERE id < %s AND (%s::text IS NULL OR source = %s)
             AND (%s::text IS NULL OR action = %s) AND (%s::text IS NULL OR outcome = %s)
             AND (%s::date IS NULL OR occurred_at >= (%s::date::timestamp AT TIME ZONE 'Europe/Berlin'))
             AND (%s::date IS NULL OR occurred_at < ((%s::date + 1)::timestamp AT TIME ZONE 'Europe/Berlin'))
           ORDER BY id DESC LIMIT 21""",
        (before, *(filters.get(field) for field in allowed for _ in range(2)), start, start, end, end),
    ).fetchall()
    return {"items": rows[:20], "next": rows[19]["id"] if len(rows) > 20 else None}

def get_exchange(db, event_id):
    return db.execute(
        """SELECT exchange.model, exchange.messages, exchange.response
           FROM finance_audit AS event
           JOIN assistant_exchanges AS exchange ON exchange.id = COALESCE(
               event.exchange_id, (
                   SELECT original.exchange_id FROM finance_audit AS original
                   WHERE original.proposal_id = event.proposal_id AND original.exchange_id IS NOT NULL
                   ORDER BY original.id LIMIT 1
               )
           )
           WHERE event.id = %s""",
        (event_id,),
    ).fetchone()
