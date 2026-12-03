"""OpenAI-compatible client configuration for the financial assistant."""

import os
from urllib.parse import urlsplit

from openai import OpenAI

OPENAI_URL = "https://api.openai.com/v1"
DEFAULT_MODEL = "gpt-5.4-mini"


def assistant_client() -> tuple[OpenAI, str]:
    """Create a client on demand so the local finance app works without an API key."""
    custom_url = os.environ.get("OPENAI_BASE_URL", "").strip()
    base_url = custom_url or OPENAI_URL
    endpoint = urlsplit(base_url)
    if endpoint.scheme not in ("http", "https") or not endpoint.hostname or any(
        (endpoint.username, endpoint.password, endpoint.query, endpoint.fragment)
    ):
        raise ValueError("OPENAI_BASE_URL must be a valid HTTP(S) base URL.")

    model = os.environ.get("FINANCE_ASSISTANT_MODEL", "").strip()
    if custom_url:
        if not model:
            raise ValueError("Defina FINANCE_ASSISTANT_MODEL para o provedor configurado.")
        api_key = os.environ.get("FINANCE_ASSISTANT_API_KEY", "").strip() or "local"
    else:
        api_key = os.environ.get("OPENAI_API_KEY", "").strip()
        if not api_key:
            raise ValueError("Defina OPENAI_API_KEY para usar a API da OpenAI.")

    return OpenAI(base_url=base_url, api_key=api_key, timeout=30.0), model or DEFAULT_MODEL
