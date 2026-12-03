"""HTTP entry points for the category catalog and stored covers."""

import json
import re

import psycopg
from psycopg.rows import dict_row

import category_review
from category_catalog import CategoryInUse, change_category, create_category, list_categories
from category_covers import present_cover, queue_cover

CATALOG = "/api/category-catalog"
ITEM = re.compile(CATALOG + r"/([1-9][0-9]{0,18})(/cover)?")
covers_enabled = False


def read_payload(handler):
    size = int(handler.headers.get("Content-Length", "0"))
    if not 0 < size <= 8192:
        raise ValueError("Invalid request size.")
    payload = json.loads(handler.rfile.read(size))
    if not isinstance(payload, dict):
        raise ValueError("Invalid data.")
    return payload


def handle_category_request(handler, method, path):
    if path == category_review.ENDPOINT:
        return handle_review(handler, method)
    match = ITEM.fullmatch(path)
    if path != CATALOG and not match:
        return False
    record_id = int(match[1]) if match else None
    cover = bool(match and match[2])
    allowed = {"GET", "POST"} if record_id is None or cover else {"PATCH", "DELETE"}
    if method not in allowed or (record_id is not None and record_id >= 2**63):
        handler.json(404, {"error": "Category unavailable."})
        return True
    has_payload = method == "PATCH" or (method == "POST" and not cover)
    if has_payload and handler.headers.get_content_type() != "application/json":
        handler.json(415, {"error": "Envie dados em JSON."})
        return True
    if cover and method == "POST" and not covers_enabled:
        handler.json(503, {"error": "Cover generation is unavailable. Configure the OpenAI connection."})
        return True
    try:
        payload = read_payload(handler) if has_payload else None
        with psycopg.connect(row_factory=dict_row, connect_timeout=3) as db:
            if cover and method == "GET":
                row = db.execute("SELECT cover_webp FROM categories WHERE id = %s", (record_id,)).fetchone()
                if not row or row["cover_webp"] is None:
                    raise LookupError("Cover unavailable.")
                result, status = row["cover_webp"], 200
            elif cover:
                row = queue_cover(db, record_id)
                if row is None:
                    raise LookupError("Category unavailable.")
                result, status = row, 202
            elif method == "GET":
                result, status = {"items": [present_cover(row, covers_enabled) for row in list_categories(db)]}, 200
            elif method == "POST":
                result, status = present_cover(create_category(db, payload), covers_enabled), 201
            else:
                result = change_category(db, record_id, payload)
                if method == "PATCH":
                    result = present_cover(result, covers_enabled)
                status = 200
        if cover and method == "GET":
            handler.respond(status, result, "image/webp")
        else:
            handler.json(status, result)
    except CategoryInUse as error:
        handler.json(409, {"error": str(error)})
    except (ValueError, UnicodeError, RecursionError) as error:
        handler.json(400, {"error": str(error)})
    except LookupError as error:
        handler.json(404, {"error": str(error)})
    except psycopg.errors.UniqueViolation:
        handler.json(409, {"error": "A category of this type with this name already exists."})
    except psycopg.errors.ForeignKeyViolation:
        handler.json(409, {"error": "This category has financial links. You can archive it."})
    except psycopg.errors.LockNotAvailable:
        handler.json(409, {"error": "Another financial change is in progress. Try again."})
    except psycopg.Error:
        handler.json(503, {"error": "Could not access the category catalog."})
    return True


def handle_review(handler, method):
    try:
        with psycopg.connect(row_factory=dict_row, connect_timeout=3) as db:
            if method == "GET":
                result = {"items": category_review.issues(db)}
            elif method == "POST" and handler.headers.get_content_type() == "application/json":
                result = category_review.resolve(db, read_payload(handler))
            else:
                handler.json(415 if method == "POST" else 404, {"error": "Envie dados em JSON."})
                return True
        handler.json(200, result)
    except (ValueError, UnicodeError, RecursionError) as error:
        handler.json(400, {"error": str(error)})
    except LookupError as error:
        handler.json(404, {"error": str(error)})
    except psycopg.errors.UniqueViolation:
        handler.json(409, {"error": "A budget recurrence already exists for this month, currency, and category. Review the limits before choosing."})
    except psycopg.Error:
        handler.json(503, {"error": "Could not review the migration."})
    return True
