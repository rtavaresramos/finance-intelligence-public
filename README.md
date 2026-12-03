# Finance Intelligence

Finance Intelligence is a local dashboard for tracking personal finances. Organize accounts, transactions, budgets, credit cards, and upcoming obligations in one workspace. The app uses a Python service and a PostgreSQL database managed by Docker Compose.

## What you can do

| Area | Capabilities |
| --- | --- |
| Accounts and transactions | Record income, expenses, and transfers across accounts and currencies. |
| Planning | Set category budgets and review cash flow, recurring income, and the financial calendar. |
| Credit | Track card statements, payments, and installment plans. |
| Assets | Track property commitments and related cash flows. |
| Finance Assistant | Use an optional AI provider to ask about records and review proposed changes before saving. |
| Demo | Explore a read-only workspace with synthetic accounts, movements, and obligations. |

## Install and run

Requires Docker with the Compose plugin. Clone this repository, then run:

```sh
cp .env.example .env
```

Set `FINANCEIRO_DB_PASSWORD` in `.env` to a new local password. Then start the app:

```sh
docker compose up -d --build --wait
```

Open [the local dashboard](http://127.0.0.1:18080). A fresh database starts with no accounts or transactions. Add an account to begin. PostgreSQL uses a persistent Docker volume. Use `docker compose down` to stop the app and keep that volume.

## Try the demo

Select **Demo** in the dashboard to explore synthetic accounts and transactions in read-only mode.

## Optional finance assistant

The finance assistant is optional. Configure a provider with the variables documented in `.env.example` only if you want to enable it. Assistant requests can use context from your financial records. Proposed changes require confirmation in the interface.

## Feature map and user flows

| Map | What it shows | Editable source |
| --- | --- | --- |
| [Feature map](docs/diagrams/feature-map.html) | Accounts, planning, credit, assets, and the assistant | [Archify JSON](docs/diagrams/feature-map.archify.json) |
| [User flow guide](docs/flows/README.md) | State charts for common journeys, with data relationships and links to the implementation | Archify JSON in the guide |

Download either HTML file and open it in a browser to explore the interactive diagram.

### Feature map preview

![Feature map](docs/diagrams/feature-map.svg)

### Example user flow

![Example user flow](docs/flows/accounts.svg)

[Browse all state charts and data relationships](docs/flows/README.md).

## Development checks

Run the demo fixture tests with Node.js 24:

```sh
node --test tests/*.test.mjs
```
