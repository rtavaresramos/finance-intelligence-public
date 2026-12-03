import json
import re
from datetime import date, datetime
from zoneinfo import ZoneInfo
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import psycopg
from psycopg.rows import dict_row

from recurring import agenda
from credit import plans
from finance import change_record, reconcile_property_payment
from property_flows import property_schedule, save_property_due, change_property_due, save_valuation, save_remittance, save_components
from assistant import create_proposal, decide, interpret, list_logs, manual_write, get_exchange, log, save_exchange, ProviderError
import budget_limits
import category_routes
from category_catalog import migrate_categories
from category_covers import start_cover_worker
from server_reads import assistant_data, list_movements, read_data

from web_assets import ASSETS

ROOT = Path(__file__).resolve().parent
class Handler(BaseHTTPRequestHandler):
    def respond(self, status, content, content_type):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(content)

    def json(self, status, data):
        self.respond(status, json.dumps(data, default=str).encode(), "application/json")

    def do_GET(self):
        path = urlsplit(self.path).path
        if category_routes.handle_category_request(self, "GET", path) or budget_limits.handle_request(self, "GET", path):
            return
        if path in ASSETS:
            name, content_type = ASSETS[path]
            self.respond(200, (ROOT / "web" / name).read_bytes(), content_type)
        elif path == "/api/movements":
            list_movements(self)
        elif path == "/api/categories":
            try:
                with psycopg.connect(row_factory=dict_row, connect_timeout=3) as db:
                    categories = db.execute("""
                        SELECT DISTINCT name AS category FROM categories
                        WHERE archived_at IS NULL ORDER BY category
                    """).fetchall()
                self.json(200, {"items": [row["category"] for row in categories]})
            except psycopg.Error:
                self.json(503, {"error": "Could not query categories."})
        elif path == "/api/data":
            read_data(self)
        elif path == "/api/property-payment-candidates":
            query = parse_qs(urlsplit(self.path).query)
            try:
                paid_on = date.fromisoformat(query.get("date", [""])[0])
                amount = int(query.get("amount", [""])[0])
                if not 0 < amount < 2**63:
                    raise ValueError
                with psycopg.connect(row_factory=dict_row, connect_timeout=3) as db:
                    items = db.execute("""
                        SELECT m.id, m.occurred_on, m.cents, m.description, a.name AS account
                        FROM movements m JOIN accounts a ON a.id=m.account_id
                        WHERE m.kind='expense' AND a.currency='BRL'
                        AND (m.cents=%s OR m.occurred_on BETWEEN %s::date - 30 AND %s::date + 30)
                        AND NOT EXISTS (SELECT 1 FROM property_cash_links WHERE movement_id=m.id)
                        AND NOT EXISTS (SELECT 1 FROM card_payments WHERE movement_id=m.id)
                        AND NOT EXISTS (SELECT 1 FROM credit_installments WHERE movement_id=m.id)
                        AND NOT EXISTS (SELECT 1 FROM recurring_receipts WHERE movement_id=m.id)
                        AND NOT EXISTS (SELECT 1 FROM property_due_payments WHERE movement_id=m.id)
                        AND NOT EXISTS (SELECT 1 FROM remittances WHERE m.id IN (debit_id,credit_id,fee_id))
                        ORDER BY (m.cents=%s) DESC, abs(m.occurred_on - %s::date), m.id DESC LIMIT 30
                    """, (amount, paid_on, paid_on, amount, paid_on)).fetchall()
                self.json(200, {"items": items})
            except ValueError:
                self.json(400, {"error": "Confira o valor e a data da baixa."})
            except psycopg.Error:
                self.json(503, {"error": "Could not query debits in BRL."})
        elif path == "/api/property-statements":
            try:
                with psycopg.connect(row_factory=dict_row, connect_timeout=3) as db:
                    items = db.execute("""
                        SELECT s.id, s.property_name, s.currency, s.contract_on, s.as_of, s.contract_cents,
                               s.outstanding_cents, s.outstanding_installments,
                               lower(btrim(s.property_name)) AS property_key,
                               v.valued_on, v.value_cents, v.source AS valuation_source, v.share_percent,
                               COALESCE((SELECT jsonb_agg(jsonb_build_object(
                                   'group', p.installment_group, 'number', p.installment_number,
                                   'due_on', p.due_on, 'paid_on', p.paid_on, 'paid_cents', p.paid_cents,
                                   'movement_id', l.movement_id, 'movement_on', m.occurred_on,
                                   'movement_cents', m.cents, 'movement_account', a.name,
                                   'principal_cents', pc.principal_cents, 'interest_cents', pc.interest_cents,
                                   'charges_cents', pc.charges_cents,
                                   'scheduled_paid_cents', scheduled.paid_cents
                               ) ORDER BY p.paid_on DESC, p.due_on DESC)
                               FROM property_payments p
                               LEFT JOIN property_cash_links l ON l.property_key=lower(btrim(s.property_name))
                                   AND l.contract_on=s.contract_on AND l.installment_group=p.installment_group
                                   AND l.installment_number=p.installment_number
                               LEFT JOIN property_payment_components pc ON pc.property_key=lower(btrim(s.property_name))
                                   AND pc.contract_on=s.contract_on AND pc.installment_group=p.installment_group
                                   AND pc.installment_number=p.installment_number
                               LEFT JOIN LATERAL (
                                  SELECT SUM(sm.cents)::bigint AS paid_cents
                                  FROM property_due pd JOIN property_due_payments pp ON pp.due_id=pd.id
                                  JOIN movements sm ON sm.id=pp.movement_id
                                  WHERE pd.property_key=lower(btrim(s.property_name)) AND pd.contract_on=s.contract_on
                                  AND pd.installment_group=p.installment_group AND pd.installment_number=p.installment_number
                               ) scheduled ON true
                               LEFT JOIN movements m ON m.id=l.movement_id
                               LEFT JOIN accounts a ON a.id=m.account_id
                               WHERE p.statement_id = s.id), '[]') AS payments
                        FROM property_statements s LEFT JOIN LATERAL (
                            SELECT valued_on,value_cents,source,share_percent FROM property_valuations
                            WHERE property_key=lower(btrim(s.property_name)) AND contract_on=s.contract_on
                            ORDER BY valued_on DESC LIMIT 1
                        ) v ON true ORDER BY s.as_of DESC,s.id DESC
                    """).fetchall()
                self.json(200, {"items": items})
            except psycopg.Error:
                self.json(503, {"error": "Could not query assets."})
        elif path == "/api/due-today":
            try:
                today = datetime.now(ZoneInfo("Europe/Berlin")).date().isoformat()
                with psycopg.connect(row_factory=dict_row, connect_timeout=3) as db:
                    db.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
                    property_due = [row for row in property_schedule(db, date.fromisoformat(today))
                                    if str(row["due_on"]) == today and not row["complete"]]
                    recurring = [row for row in agenda(db) if str(row["next_on"]) == today]
                    installments = [
                        {"plan": {"id": plan["id"], "name": plan["name"], "currency": plan["currency"]},
                         "installment": installment}
                        for plan in plans(db) if not plan["cancelled_at"]
                        for installment in plan["installments"]
                        if installment["due_on"] == today and installment["movement_id"] is None
                        and not installment["paid_before_tracking"]
                    ]
                self.json(200, {"date": today, "recurring": recurring, "installments": installments, "property_due": property_due})
            except psycopg.Error:
                self.json(503, {"error": "Could not query today commitments."})
        elif path == "/api/recurring-income":
            try:
                with psycopg.connect(row_factory=dict_row, connect_timeout=3) as db:
                    items = agenda(db)
                self.json(200, {"items": items})
            except psycopg.Error:
                self.json(503, {"error": "Could not query receipts."})
        elif path.startswith("/api/logs/"):
            try:
                event_id = int(path.removeprefix("/api/logs/"))
                if not 0 < event_id < 2**63:
                    raise ValueError
                with psycopg.connect(row_factory=dict_row, connect_timeout=3) as db:
                    result = get_exchange(db, event_id)
                self.json(200, result) if result else self.json(404, {"error": "Interaction unavailable."})
            except ValueError:
                self.json(400, {"error": "Invalid event."})
            except psycopg.Error:
                self.json(503, {"error": "Could not query the interaction."})
        elif path == "/api/logs":
            try:
                query = parse_qs(urlsplit(self.path).query)
                before = int(query.get("before", [str(2**63 - 1)])[0])
                if not 0 < before < 2**63:
                    raise ValueError
                with psycopg.connect(row_factory=dict_row, connect_timeout=3) as db:
                    result = list_logs(db, before, query)
                self.json(200, result)
            except ValueError:
                self.json(400, {"error": "Invalid filters or log page."})
            except psycopg.Error:
                self.json(503, {"error": "Could not query logs."})
        else:
            self.json(404, {"error": "Page unavailable."})

    def do_PATCH(self):
        self.change_financial_record(delete=False)

    def do_DELETE(self):
        self.change_financial_record(delete=True)

    def change_financial_record(self, delete):
        path = urlsplit(self.path).path
        if category_routes.handle_category_request(self, "DELETE" if delete else "PATCH", path):
            return
        match = re.fullmatch(r"/api/(accounts|movements|budgets|recurring-income|property-statements)/([1-9][0-9]{0,18})(?:/payments/([1-9][0-9]{0,8})/([1-9][0-9]{0,8}))?", path)
        if not match or int(match[2]) >= 2**63 or (match[3] and match[1] != "property-statements"):
            self.json(404, {"error": "Record unavailable."})
            return
        try:
            payload = None
            if not delete:
                if self.headers.get_content_type() != "application/json":
                    self.json(415, {"error": "Envie dados em JSON."})
                    return
                size = int(self.headers.get("Content-Length", "0"))
                if not 0 < size <= 8192:
                    raise ValueError("Invalid request size.")
                payload = json.loads(self.rfile.read(size))
                if not isinstance(payload, dict):
                    raise ValueError("Invalid data.")
            with psycopg.connect(row_factory=dict_row, connect_timeout=3) as db:
                record_id = int(match[2])
                payment = (int(match[3]), int(match[4])) if match[3] else None
                action = change_record(db, match[1], record_id, payload, payment)
                log(db, "manual", action, "deleted" if delete else "updated", record_id=record_id)
            self.json(200, {"record_id": record_id})
        except (ValueError, UnicodeError) as error:
            self.json(400, {"error": str(error)})
        except LookupError as error:
            self.json(404, {"error": str(error)})
        except psycopg.errors.ForeignKeyViolation:
            self.json(409, {"error": "This record is linked to other financial data and cannot be deleted."})
        except psycopg.errors.UniqueViolation:
            self.json(409, {"error": "A record with these data already exists."})
        except psycopg.Error:
            self.json(503, {"error": "Could not save to the database."})

    def do_POST(self):
        path = urlsplit(self.path).path
        if category_routes.handle_category_request(self, "POST", path) or budget_limits.handle_request(self, "POST", path):
            return
        manual = {"/api/cards": "card_create", "/api/cards/update": "card_update", "/api/cards/charge": "card_charge",
                  "/api/cards/confirm": "card_confirm", "/api/cards/pay": "card_pay",
                  "/api/cards/unlink": "card_unlink", "/api/cards/recurring/update": "card_update_recurring", "/api/cards/recurring": "card_recurring",
                  "/api/cards/adjust": "card_adjust", "/api/cards/move": "card_move_charge", "/api/cards/migrate": "card_migrate","/api/credit": "credit_plan", "/api/credit/update": "credit_update",
                  "/api/credit/payment": "credit_payment", "/api/credit/cancel": "credit_cancel",
                  "/api/budgets": "budget", "/api/accounts": "account", "/api/movements": "movement",
                  "/api/recurring-income": "recurring_income", "/api/recurring-expense": "recurring_expense",
                  "/api/recurring-income/update": "recurring_income_update",
                  "/api/recurring-income/receipt": "recurring_income_receipt"}
        decisions = {"/api/assistant/confirm": "confirmed", "/api/assistant/cancel": "cancelled"}
        property_flows = {
            "/api/property-due": (save_property_due, {}, "property"),
            "/api/property-due/estimate": (change_property_due, {"update_estimate": True}, "property"),
            "/api/property-due/reserve": (change_property_due, {"reserve": True}, "property"),
            "/api/property-due/pay": (change_property_due, {}, "property"),
            "/api/property-components": (save_components, {}, "property"),
            "/api/property-valuations": (save_valuation, {}, "property"),
            "/api/remittances": (save_remittance, {}, "movement"),
            "/api/remittances/receive": (save_remittance, {"receive": True}, "movement"),
        }
        property_action = path in ("/api/property-payments/link", "/api/property-payments/unlink")
        if path not in manual and path not in decisions and path != "/api/assistant/chat" and not property_action and path not in property_flows:
            self.json(404, {"error": "Action unavailable."})
            return
        if self.headers.get_content_type() != "application/json":
            self.json(415, {"error": "Envie dados em JSON."})
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 8192:
                raise ValueError("Invalid request size.")
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict):
                raise ValueError("Invalid data.")
            connect = lambda: psycopg.connect(row_factory=dict_row, connect_timeout=3)
            if path in property_flows:
                write, options, audit_action = property_flows[path]
                today = datetime.now(ZoneInfo("Europe/Berlin")).date()
                with connect() as db:
                    record_id = write(db, data, today, **options)
                    log(db, "manual", audit_action, "updated", record_id=record_id)
                result, status = {"record_id": record_id}, 200
            elif property_action:
                unlink = path.endswith("/unlink")
                data["today"] = datetime.now(ZoneInfo("Europe/Berlin")).date().isoformat()
                with connect() as db:
                    movement_id, changed = reconcile_property_payment(db, data, unlink=unlink)
                    if changed:
                        log(db, "manual", "property", "updated", record_id=movement_id)
                result, status = {"movement_id": movement_id}, 200
            elif path == "/api/assistant/chat":
                with connect() as db:
                    context = assistant_data(db)
                try:
                    interpretation, exchange = interpret(data, *context)
                except ProviderError as error:
                    with connect() as db:
                        log(db, "assistant", "chat", "failed", exchange_id=save_exchange(db, error.exchange))
                    raise
                with connect() as db:
                    result, status = create_proposal(db, interpretation, exchange)
            else:
                with connect() as db:
                    if path in manual:
                        result, status = manual_write(db, manual[path], data)
                    else:
                        result, status = decide(db, data, decisions[path])
        except (ValueError, UnicodeError) as error:
            self.json(400, {"error": str(error)})
        except LookupError as error:
            self.json(404, {"error": str(error)})
        except ProviderError as error:
            self.json(502, {"error": str(error)})
        except psycopg.errors.UniqueViolation:
            self.json(503, {"error": "Could not save to the database."})
        except psycopg.Error:
            self.json(503, {"error": "Could not save to the database."})
        else:
            self.json(status, result)


if __name__ == "__main__":
    with psycopg.connect(row_factory=dict_row, connect_timeout=5) as db:
        db.execute((ROOT / "schema.sql").read_text())
        migrate_categories(db)
        budget_limits.migrate_budget_limits(db)
    category_routes.covers_enabled = start_cover_worker()
    ThreadingHTTPServer(("0.0.0.0", 8000), Handler).serve_forever()
