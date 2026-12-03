ASSETS = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/landing": ("landing.html", "text/html; charset=utf-8"),
    "/landing-preview.js": ("landing-preview.js", "text/javascript; charset=utf-8"),
    "/overview-privacy.css": ("overview-privacy.css", "text/css; charset=utf-8"),
    "/insights.css": ("insights.css", "text/css; charset=utf-8"),
    "/insights.js": ("insights.js", "text/javascript; charset=utf-8"),
    "/notifications.css": ("notifications.css", "text/css; charset=utf-8"),
    "/audit.css": ("audit.css", "text/css; charset=utf-8"),
    "/finance-theme.css": ("finance-theme.css", "text/css; charset=utf-8"),
    "/styles.css": ("styles.css", "text/css; charset=utf-8"),
    "/credit-cards.css": ("credit-cards.css", "text/css; charset=utf-8"),
    "/nubank-mark.svg": ("nubank-mark.svg", "image/svg+xml"),
    "/ui-lab.js": ("ui-lab.js", "text/javascript; charset=utf-8"),
    "/ui-lab.css": ("ui-lab.css", "text/css; charset=utf-8"),
    "/category-activity.js": ("category-activity.js", "text/javascript; charset=utf-8"),
    "/cards.js": ("cards.js", "text/javascript; charset=utf-8"),
    "/card-dialogs.js": ("card-dialogs.js", "text/javascript; charset=utf-8"),
    "/quick-actions.css": ("quick-actions.css", "text/css; charset=utf-8"),
    "/finance-panels.css": ("finance-panels.css", "text/css; charset=utf-8"),
    "/display.js": ("display.js", "text/javascript; charset=utf-8"),
    "/property-flows.js": ("property-flows.js", "text/javascript; charset=utf-8"),
    "/report-display.js": ("report-display.js", "text/javascript; charset=utf-8"),
    "/report-layout.js": ("report-layout.js", "text/javascript; charset=utf-8"),
    "/render-page.js": ("render-page.js", "text/javascript; charset=utf-8"),
    "/record-actions.js": ("record-actions.js", "text/javascript; charset=utf-8"),
    "/api.js": ("api.js", "text/javascript; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
    "/interface-hints.js": ("interface-hints.js", "text/javascript; charset=utf-8"),
    "/icons.js": ("icons.js", "text/javascript; charset=utf-8"),
    "/fonts/inter.ttf": ("fonts/inter.ttf", "font/ttf"),
    "/fonts/space-grotesk.ttf": ("fonts/space-grotesk.ttf", "font/ttf"),
    "/cash-flow-data.js": ("cash-flow-data.js", "text/javascript; charset=utf-8"),
    "/demo.js": ("demo.js", "text/javascript; charset=utf-8"),
}

ASSETS.update({
    f"/landing/{name}": (f"landing/{name}", content_type)
    for name, content_type in [
        ("landing.css", "text/css; charset=utf-8"), ("landscape.js", "text/javascript; charset=utf-8"),
        ("favicon.png", "image/png"),
        *((f"alpine-{layer}{size}.webp", "image/webp")
          for layer in ("valley", "ridge") for size in ("", "-mobile")),
    ]
})
