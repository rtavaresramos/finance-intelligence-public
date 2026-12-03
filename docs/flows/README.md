# Finance Intelligence user flows

Use the index to follow a journey from its entry point through confirmation, feedback, or the next available step. The diagrams describe the version in this repository. Select an HTML link to download the interactive file and open it in a browser.

## How the journeys connect

Start with an [account](accounts.html) and the [categories](categories.html) you need. Use both when [recording a movement](movements.html), or attach a [card](cards.html) to an account.

A [statement payment](statements.html), [recurring occurrence](recurring.html), [installment](installments.html), or [property payment](property.html) can connect a planned obligation with the corresponding cash movement. The [reports](reports.html) bring actuals and forecasts together.

## Journey index

| Journey | What happens | Editable source |
| --- | --- | --- |
| [Create an account](accounts.html) | A saved account becomes available for movements, cards, and recurring plans. | [Archify JSON](accounts.archify.json) |
| [Record income, expense, or transfer](movements.html) | Transfers link two distinct accounts of the same currency. Income and expenses use categories of the corresponding kind. | [Archify JSON](movements.archify.json) |
| [Create or maintain a category](categories.html) | Expense and income categories have separate kinds. A category in use cannot be removed through the unused-category path. | [Archify JSON](categories.archify.json) |
| [Register a credit card](cards.html) | A card belongs to an existing account. Its cycle settings feed statement generation. | [Archify JSON](cards.archify.json) |
| [Record a charge and pay a statement](statements.html) | The charge belongs to a card statement. Payment links that statement to a cash movement. | [Archify JSON](statements.archify.json) |
| [Schedule a recurring card charge](card-recurring.html) | A recurring card charge belongs to a card and can generate a charge for a billing cycle. | [Archify JSON](card-recurring.archify.json) |
| [Set a category budget](budget.html) | The budget rule belongs to a category and is displayed against spending. | [Archify JSON](budget.archify.json) |
| [Plan and record a recurring movement](recurring.html) | Recording an occurrence links the series to a movement and advances the next date where applicable. | [Archify JSON](recurring.archify.json) |
| [Set up and pay an installment plan](installments.html) | A plan creates installments. Marking a payment can link an installment to a movement. | [Archify JSON](installments.archify.json) |
| [Track and reconcile a property payment](property.html) | A property obligation points to an account. Payments can be linked to cash movements. | [Archify JSON](property.archify.json) |
| [Review an assistant proposal](assistant.html) | The assistant can propose a write. Saving still requires user confirmation. | [Archify JSON](assistant.archify.json) |
| [Send and receive a remittance](remittance.html) | A remittance links the outgoing movement and receiving account. Receipt can link the incoming movement and any fee. | [Archify JSON](remittance.archify.json) |
| [Inspect the activity log](activity.html) | The log distinguishes manual changes and assistant actions and can reference a proposal or exchange. | [Archify JSON](activity.archify.json) |
| [Review cash flow and calendar](reports.html) | Reports combine stored movements with scheduled obligations and forecasts. | [Archify JSON](reports.archify.json) |

## How the records relate

| Record | Relationship and effect |
| --- | --- |
| Account | Owns movements; a transfer also references a destination account. A card, recurring series, installment plan, or property due item selects an account. |
| Category | Categorizes income or expense movements and can be linked to card charges, recurring series, installment plans, and budget rules. |
| Card → statement → charge | A card owns statements, and a statement owns charges. A card payment links a statement and a unique cash movement. |
| Recurring series → receipt → movement | Each recorded occurrence links its series and a unique cash movement. |
| Credit plan → installment | The plan belongs to an account and can reference a card. An installment can reference a payment movement. |
| Property obligation → payment | A due item references an account. Its payments link to cash movements. Property statements own property payments. |
| Assistant proposal → audit | The audit entry can reference a proposal and the assistant exchange. |

```mermaid
erDiagram
  ACCOUNT ||--o{ MOVEMENT : owns
  ACCOUNT |o--o{ MOVEMENT : receives_transfer
  ACCOUNT ||--o{ CARD : funds
  CARD ||--o{ STATEMENT : generates
  STATEMENT ||--o{ CARD_CHARGE : contains
  STATEMENT ||--o{ CARD_PAYMENT : has
  MOVEMENT ||--o| CARD_PAYMENT : reconciles
  CATEGORY |o--o{ MOVEMENT : classifies
  CATEGORY |o--o{ CARD_CHARGE : classifies
  CATEGORY ||--o{ BUDGET_RULE : limits
  ACCOUNT ||--o{ RECURRING_SERIES : funds
  RECURRING_SERIES ||--o{ RECEIPT : records
  MOVEMENT ||--o| RECEIPT : realizes
  ACCOUNT ||--o{ CREDIT_PLAN : funds
  CARD |o--o{ CREDIT_PLAN : tracks
  CREDIT_PLAN ||--o{ INSTALLMENT : schedules
  MOVEMENT |o--o{ INSTALLMENT : pays
  ACCOUNT ||--o{ PROPERTY_DUE : funds
  PROPERTY_DUE ||--o{ PROPERTY_DUE_PAYMENT : settles
  MOVEMENT ||--o| PROPERTY_DUE_PAYMENT : links
```

[Database schema](../../app/schema.sql) · [Category links](../../app/category_catalog.py) · [Budget rules](../../app/budget_limits.py)

## State chart previews

<details>
<summary>Create an account</summary>

![Create an account](accounts.svg)

[Create an account interactive chart](accounts.html) · [finance.py](../../app/finance.py) · [account-editor.tsx](../../app/ui-lab/account-editor.tsx)

</details>

<details>
<summary>Record income, expense, or transfer</summary>

![Record income, expense, or transfer](movements.svg)

[Record income, expense, or transfer interactive chart](movements.html) · [finance.py](../../app/finance.py) · [category_catalog.py](../../app/category_catalog.py)

</details>

<details>
<summary>Create or maintain a category</summary>

![Create or maintain a category](categories.svg)

[Create or maintain a category interactive chart](categories.html) · [category_catalog.py](../../app/category_catalog.py) · [category_routes.py](../../app/category_routes.py)

</details>

<details>
<summary>Register a credit card</summary>

![Register a credit card](cards.svg)

[Register a credit card interactive chart](cards.html) · [cards.py](../../app/cards.py) · [schema.sql](../../app/schema.sql)

</details>

<details>
<summary>Record a charge and pay a statement</summary>

![Record a charge and pay a statement](statements.svg)

[Record a charge and pay a statement interactive chart](statements.html) · [cards.py](../../app/cards.py) · [schema.sql](../../app/schema.sql)

</details>

<details>
<summary>Schedule a recurring card charge</summary>

![Schedule a recurring card charge](card-recurring.svg)

[Schedule a recurring card charge interactive chart](card-recurring.html) · [cards.py](../../app/cards.py) · [schema.sql](../../app/schema.sql)

</details>

<details>
<summary>Set a category budget</summary>

![Set a category budget](budget.svg)

[Set a category budget interactive chart](budget.html) · [budget_limits.py](../../app/budget_limits.py) · [demo.js](../../app/web/demo.js)

</details>

<details>
<summary>Plan and record a recurring movement</summary>

![Plan and record a recurring movement](recurring.svg)

[Plan and record a recurring movement interactive chart](recurring.html) · [recurring.py](../../app/recurring.py) · [schema.sql](../../app/schema.sql)

</details>

<details>
<summary>Set up and pay an installment plan</summary>

![Set up and pay an installment plan](installments.svg)

[Set up and pay an installment plan interactive chart](installments.html) · [credit.py](../../app/credit.py) · [schema.sql](../../app/schema.sql)

</details>

<details>
<summary>Track and reconcile a property payment</summary>

![Track and reconcile a property payment](property.svg)

[Track and reconcile a property payment interactive chart](property.html) · [property_flows.py](../../app/property_flows.py) · [finance.py](../../app/finance.py) · [schema.sql](../../app/schema.sql)

</details>

<details>
<summary>Review an assistant proposal</summary>

![Review an assistant proposal](assistant.svg)

[Review an assistant proposal interactive chart](assistant.html) · [assistant.py](../../app/assistant.py) · [server.py](../../app/server.py)

</details>

<details>
<summary>Send and receive a remittance</summary>

![Send and receive a remittance](remittance.svg)

[Send and receive a remittance interactive chart](remittance.html) · [property_flows.py](../../app/property_flows.py) · [schema.sql](../../app/schema.sql)

</details>

<details>
<summary>Inspect the activity log</summary>

![Inspect the activity log](activity.svg)

[Inspect the activity log interactive chart](activity.html) · [finance_audit.py](../../app/finance_audit.py) · [index.html](../../app/web/index.html)

</details>

<details>
<summary>Review cash flow and calendar</summary>

![Review cash flow and calendar](reports.svg)

[Review cash flow and calendar interactive chart](reports.html) · [report-layout.js](../../app/web/report-layout.js) · [cash-flow-data.js](../../app/web/cash-flow-data.js)

</details>
