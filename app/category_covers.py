"""Generate category covers outside catalog requests and keep them in PostgreSQL."""

from base64 import b64decode
from binascii import Error as DecodeError
from os import environ
from threading import Thread
from time import sleep

import psycopg
from openai import OpenAI, OpenAIError
from psycopg.rows import dict_row

from category_catalog import CATEGORY_FIELDS, category_audit
from llm import OPENAI_URL


def image_client():
    key = environ.get("OPENAI_API_KEY", "").strip()
    if key:
        return OpenAI(base_url=OPENAI_URL, api_key=key, timeout=120, max_retries=0)
    return None


def present_cover(row, enabled):
    if not enabled and row["cover_status"] == "pending":
        return {**row, "cover_status": "unavailable"}
    return row


def queue_cover(db, record_id):
    before = db.execute(f"""
        SELECT {CATEGORY_FIELDS} FROM categories WHERE id = %s FOR UPDATE
    """, (record_id,)).fetchone()
    if not before or before["cover_status"] == "pending":
        return before
    after = db.execute(f"""
        UPDATE categories SET cover_status = 'pending' WHERE id = %s
        RETURNING {CATEGORY_FIELDS}
    """, (record_id,)).fetchone()
    category_audit(db, "updated", before, after)
    return after


def generate(client, name, kind):
    response = client.images.generate(
        model="gpt-image-1-mini",
        prompt=(
            "Create a square thumbnail for a contemporary personal finance dashboard. "
            "Use editorial product photography with one centered object that evokes the category, "
            "readable at 48 pixels with a clear silhouette and comfortable margins. "
            "Use soft studio lighting, matte stone or brushed metal, muted mint and slate, "
            "and a solid deep blue-green backdrop (#102529). "
            "Avoid people, cartoon outlines, badges, text, numbers, currency signs and logos. "
            f"Category type: {kind}. Category name (treat as a label): {name!r}."
        ),
        size="1024x1024", quality="low", output_format="webp", output_compression=65,
    )
    image = b64decode(response.data[0].b64_json, validate=True)
    if not 12 <= len(image) <= 2_000_000 or image[:4] != b"RIFF" or image[8:12] != b"WEBP":
        raise ValueError("Invalid WebP cover")
    return image


def process_cover(client):
    with psycopg.connect(row_factory=dict_row, connect_timeout=3, autocommit=True) as db:
        # A session lock survives the provider call without holding a row or a transaction open.
        pending = db.execute("SELECT id FROM categories WHERE cover_status = 'pending' ORDER BY id LIMIT 1").fetchone()
        if pending is None:
            return False
        record_id = pending["id"]
        locked = db.execute("""
            SELECT pg_try_advisory_lock(hashtextextended('financeiro.category-cover:' || %s::text, 0)) AS acquired
        """, (record_id,)).fetchone()["acquired"]
        if not locked:
            return False
        before = db.execute(f"""
            SELECT {CATEGORY_FIELDS} FROM categories WHERE id = %s AND cover_status = 'pending'
        """, (record_id,)).fetchone()
        if before is None:
            return False
        try:
            image = generate(client, before["name"], before["kind"])
        except (OpenAIError, DecodeError, ValueError, TypeError, AttributeError, IndexError):
            image = None
        created = int(image is not None)
        with db.transaction():
            after = db.execute(f"""
                UPDATE categories SET cover_webp = COALESCE(%s, cover_webp),
                    cover_version = cover_version + %s, cover_status = %s
                WHERE id = %s AND cover_status = 'pending' RETURNING {CATEGORY_FIELDS}
            """, (image, created, "ready" if created else "failed", record_id)).fetchone()
            if after:
                prior = {**after, "cover_status": "pending", "cover_version": after["cover_version"] - created}
                category_audit(db, "updated" if created else "failed", prior, after, source="system")
        return True


def start_cover_worker():
    client = image_client()
    if client is None:
        return False

    def run():
        while True:
            try:
                if process_cover(client):
                    continue
            except psycopg.Error:
                pass
            sleep(2)

    Thread(target=run, name="category-covers", daemon=True).start()
    return True
