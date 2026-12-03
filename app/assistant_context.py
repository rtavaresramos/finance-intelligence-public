import re
from unicodedata import normalize


# Narrow only requests that explicitly describe a single, supported action.
ROUTES = {
    "prepare_account": r"(?:criar|cadastrar|adicionar) (?:uma )?(?:nova )?conta",
    "prepare_credit_plan": r"(?:criar|cadastrar|registrar|adicionar) (?:um |uma )?(?:credito|compra parcelada|emprestimo|fatura)",
    "prepare_movement": r"(?:registrar|lancar|adicionar) (?:uma )?(?:despesa|transferencia)",
}
MIXED = re.compile(r"[;\n]|,(?!\d)|\.(?!\d).+|\be\b|\b(?:tambem|depois|ou|alem|outr[oa]s?|recorrent\w*|mensal\w*|trimestr\w*|semanal\w*|anual\w*|assinatura|todo|toda|cada)\b")
SERIES_FIELDS = ("id", "name", "direction", "next_on", "account_id", "source_id", "currency", "expected_cents", "frequency")


def select_context(message, history, accounts, income_series, tools):
    text = "".join(ch for ch in normalize("NFD", message.lower()) if not "\u0300" <= ch <= "\u036f")
    selected = list(tools)
    if not history and not MIXED.search(text) and not re.search(r"\b(?:cartao|cartoes|fatura)\b", text):
        for name, pattern in ROUTES.items():
            if re.match(r"^(?:quero )?" + pattern + r"\b", text):
                selected = [name]
                break

    account_context = [{key: account[key] for key in ("id", "name", "currency")} for account in accounts]
    context = {"existing_accounts": account_context}
    if any(name.startswith("prepare_recurring_income") for name in selected):
        context["recurring_income"] = [
            {key: row[key] for key in SERIES_FIELDS if key in row} for row in income_series
        ]
    return selected, context


def token_usage(completion):
    usage = getattr(completion, "usage", None)
    return {
        key: count for key in ("prompt_tokens", "completion_tokens", "total_tokens")
        if type(count := getattr(usage, key, None)) is int and count >= 0
    }


def system_for(system, selected, tools):
    if len(selected) == len(tools):
        return system
    sections = system.split("\n\n")
    policy = {"prepare_account": "CREATE ACCOUNT", "prepare_credit_plan": "CREDIT",
              "prepare_movement": "REGISTRAR MOVIMENTO"}[selected[0]]
    return "\n\n".join([sections[0], *(section for section in sections if section.startswith(policy + " —")),
                        sections[-1]])
