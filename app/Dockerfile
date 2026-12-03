FROM node:22-alpine AS ui
WORKDIR /ui
COPY ui-lab/package.json ui-lab/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY ui-lab/ ./
RUN npm run build

FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd --system financeiro
COPY budget_limits.py category_review.py category_catalog.py category_covers.py category_routes.py server.py server_reads.py web_assets.py schema.sql llm.py finance.py property_flows.py assistant.py assistant_context.py recurring.py credit.py cards.py card_cycles.py finance_audit.py ./
COPY web ./web
COPY --from=ui /ui/dist/ ./web/
USER financeiro
EXPOSE 8000
CMD ["python", "server.py"]
