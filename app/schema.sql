CREATE TABLE IF NOT EXISTS accounts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
    currency text NOT NULL CHECK (currency IN ('EUR', 'BRL', 'USD', 'GBP', 'CHF')),
    opening_cents bigint NOT NULL,
    UNIQUE (name, currency)
);

CREATE TABLE IF NOT EXISTS movements (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    occurred_on date NOT NULL,
    kind text NOT NULL CHECK (kind IN ('income', 'expense', 'transfer')),
    description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 120),
    category text NOT NULL CHECK (char_length(category) BETWEEN 1 AND 60),
    cents bigint NOT NULL CHECK (cents > 0),
    account_id bigint NOT NULL REFERENCES accounts,
    target_id bigint REFERENCES accounts,
    CHECK ((kind = 'transfer' AND target_id IS NOT NULL AND target_id <> account_id)
        OR (kind <> 'transfer' AND target_id IS NULL))
);

CREATE INDEX IF NOT EXISTS movements_date_idx ON movements (occurred_on DESC, id DESC);

CREATE TABLE IF NOT EXISTS assistant_proposals (
    id uuid PRIMARY KEY,
    state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'confirmed', 'cancelled')),
    action text NOT NULL CHECK (action IN ('account', 'movement')),
    payload jsonb NOT NULL,
    record_id bigint
);

CREATE TABLE IF NOT EXISTS finance_audit (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    occurred_at timestamptz NOT NULL DEFAULT now(),
    source text NOT NULL,
    action text NOT NULL CHECK (action IN ('account', 'movement')),
    outcome text NOT NULL CHECK (outcome IN ('pending', 'confirmed', 'cancelled', 'failed', 'saved')),
    proposal_id uuid REFERENCES assistant_proposals(id),
    record_id bigint
);
ALTER TABLE finance_audit ADD COLUMN IF NOT EXISTS details jsonb;
ALTER TABLE finance_audit DROP CONSTRAINT IF EXISTS finance_audit_source_check;
ALTER TABLE finance_audit ADD CONSTRAINT finance_audit_source_check
  CHECK (source IN ('manual', 'assistant', 'system'));

CREATE TABLE IF NOT EXISTS assistant_exchanges (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    model text NOT NULL,
    messages jsonb NOT NULL,
    response jsonb
);

ALTER TABLE finance_audit ADD COLUMN IF NOT EXISTS exchange_id bigint REFERENCES assistant_exchanges(id);
DROP INDEX IF EXISTS finance_audit_exchange_idx;
CREATE INDEX IF NOT EXISTS finance_audit_exchange_lookup_idx ON finance_audit (exchange_id) WHERE exchange_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS finance_audit_proposal_idx ON finance_audit (proposal_id) WHERE exchange_id IS NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'finance_audit'::regclass AND conname = 'finance_audit_event_type_check'
    ) THEN
        ALTER TABLE finance_audit DROP CONSTRAINT finance_audit_action_check;
        ALTER TABLE finance_audit DROP CONSTRAINT finance_audit_outcome_check;
        ALTER TABLE finance_audit ADD CONSTRAINT finance_audit_event_type_check
            CHECK (action IN ('account', 'movement', 'chat')
               AND outcome IN ('pending', 'confirmed', 'cancelled', 'failed', 'saved', 'answered'));
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS recurring_income (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
    account_id bigint NOT NULL REFERENCES accounts,
    source_id bigint REFERENCES accounts CHECK (source_id <> account_id),
    frequency text NOT NULL CHECK (frequency IN ('once', 'weekly', 'monthly', 'quarterly', 'yearly')),
    expected_cents bigint CHECK (expected_cents > 0),
    anchor_on date NOT NULL,
    next_on date NOT NULL,
    override_on date,
    override_cents bigint CHECK (override_cents > 0),
    version bigint NOT NULL DEFAULT 1
);

ALTER TABLE recurring_income ADD COLUMN IF NOT EXISTS direction text NOT NULL DEFAULT 'income' CHECK (direction IN ('income','expense'));
ALTER TABLE recurring_income ADD COLUMN IF NOT EXISTS category text;
ALTER TABLE recurring_income ADD COLUMN IF NOT EXISTS archived_at timestamptz;
ALTER TABLE recurring_income DROP CONSTRAINT IF EXISTS recurring_income_frequency_check;
ALTER TABLE recurring_income ADD CONSTRAINT recurring_income_frequency_check
    CHECK (frequency IN ('once', 'weekly', 'monthly', 'quarterly', 'yearly'));
ALTER TABLE recurring_income DROP CONSTRAINT IF EXISTS recurring_income_name_account_id_key;
DROP INDEX IF EXISTS recurring_income_series_name_idx;
DROP INDEX IF EXISTS recurring_income_active_name_idx;
CREATE UNIQUE INDEX IF NOT EXISTS recurring_income_direction_name_idx
    ON recurring_income (name, account_id, direction) WHERE frequency <> 'once' AND archived_at IS NULL;
DROP INDEX IF EXISTS recurring_income_once_date_idx;
DROP INDEX IF EXISTS recurring_income_active_once_date_idx;
CREATE UNIQUE INDEX IF NOT EXISTS recurring_income_direction_once_idx
    ON recurring_income (name, account_id, direction, COALESCE(override_on, next_on)) WHERE frequency = 'once' AND archived_at IS NULL;

CREATE TABLE IF NOT EXISTS recurring_receipts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    series_id bigint NOT NULL REFERENCES recurring_income,
    scheduled_on date NOT NULL,
    movement_id bigint NOT NULL UNIQUE REFERENCES movements,
    UNIQUE (series_id, scheduled_on)
);

ALTER TABLE assistant_proposals DROP CONSTRAINT IF EXISTS assistant_proposals_action_check;
ALTER TABLE assistant_proposals ADD CONSTRAINT assistant_proposals_action_check CHECK (
  action IN ('account', 'movement', 'credit_plan', 'card_charge', 'card_create', 'card_recurring', 'recurring_income', 'recurring_expense', 'recurring_income_update', 'recurring_income_receipt')
);
ALTER TABLE finance_audit DROP CONSTRAINT IF EXISTS finance_audit_event_type_check;
ALTER TABLE finance_audit ADD CONSTRAINT finance_audit_event_type_check CHECK (
  action IN ('account', 'movement', 'budget', 'category', 'property', 'chat', 'credit_plan', 'credit_update', 'credit_payment', 'credit_cancel', 'card_create', 'card_charge', 'card_confirm', 'card_pay', 'card_unlink', 'card_recurring', 'card_adjust', 'card_migrate', 'card_move_charge', 'card_update_recurring', 'card_update', 'recurring_income', 'recurring_expense', 'recurring_income_update', 'recurring_income_receipt')
    AND outcome IN ('pending', 'confirmed', 'cancelled', 'failed', 'saved', 'answered', 'updated', 'deleted')
);

CREATE TABLE IF NOT EXISTS property_statements (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source_hash text NOT NULL UNIQUE CHECK (length(source_hash) = 64),
    property_name text NOT NULL,
    currency text NOT NULL CHECK (currency = 'BRL'),
    contract_on date NOT NULL,
    as_of date NOT NULL CHECK (as_of >= contract_on),
    contract_cents bigint NOT NULL CHECK (contract_cents > 0),
    outstanding_cents bigint NOT NULL CHECK (outstanding_cents >= 0),
    outstanding_installments integer NOT NULL CHECK (outstanding_installments >= 0)
);

CREATE TABLE IF NOT EXISTS property_payments (
    statement_id bigint NOT NULL REFERENCES property_statements,
    installment_group integer NOT NULL,
    installment_number integer NOT NULL,
    due_on date NOT NULL,
    paid_on date NOT NULL,
    paid_cents bigint NOT NULL CHECK (paid_cents > 0),
    PRIMARY KEY (statement_id, installment_group, installment_number)
);

CREATE TABLE IF NOT EXISTS category_budgets (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    month date NOT NULL CHECK (EXTRACT(DAY FROM month) = 1),
    currency text NOT NULL CHECK (currency IN ('EUR', 'BRL', 'USD', 'GBP', 'CHF')),
    category text NOT NULL CHECK (char_length(category) BETWEEN 1 AND 60),
    category_key text NOT NULL,
    limit_cents bigint NOT NULL CHECK (limit_cents > 0),
    UNIQUE (month, currency, category_key)
);

CREATE TABLE IF NOT EXISTS credit_plans (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL,
    kind text NOT NULL CHECK (kind IN ('installment', 'card', 'loan')),
    provider text NOT NULL DEFAULT '',
    category text NOT NULL,
    account_id bigint NOT NULL REFERENCES accounts,
    total_cents bigint NOT NULL CHECK (total_cents > 0),
    cancelled_at timestamptz
);

CREATE TABLE IF NOT EXISTS credit_installments (
    plan_id bigint NOT NULL REFERENCES credit_plans,
    number integer NOT NULL CHECK (number > 0),
    due_on date NOT NULL,
    cents bigint NOT NULL CHECK (cents > 0),
    movement_id bigint REFERENCES movements,
    PRIMARY KEY (plan_id, number)
);
ALTER TABLE credit_installments ADD COLUMN IF NOT EXISTS paid_before_tracking boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS credit_installments_movement_idx ON credit_installments (movement_id);

ALTER TABLE accounts ADD COLUMN IF NOT EXISTS is_reserve boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS cards (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name text NOT NULL,
    account_id bigint NOT NULL REFERENCES accounts,
    close_day integer NOT NULL CHECK (close_day BETWEEN 1 AND 31),
    due_day integer NOT NULL CHECK (due_day BETWEEN 1 AND 31),
    limit_cents bigint NOT NULL CHECK (limit_cents > 0),
    UNIQUE (account_id, name)
);

ALTER TABLE credit_plans ADD COLUMN IF NOT EXISTS card_id bigint REFERENCES cards;

CREATE TABLE IF NOT EXISTS card_statements (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    card_id bigint NOT NULL REFERENCES cards,
    cycle date NOT NULL,
    closes_on date NOT NULL,
    due_on date NOT NULL CHECK (due_on >= closes_on),
    official_cents bigint,
    UNIQUE (card_id, cycle)
);

CREATE TABLE IF NOT EXISTS card_charges (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    statement_id bigint NOT NULL REFERENCES card_statements,
    description text NOT NULL,
    category text,
    purchased_on date NOT NULL,
    processed_on date,
    cents bigint NOT NULL CHECK (cents <> 0),
    installment integer,
    installment_count integer,
    series_id bigint REFERENCES card_charges
);

CREATE TABLE IF NOT EXISTS card_payments (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    statement_id bigint NOT NULL REFERENCES card_statements,
    movement_id bigint NOT NULL UNIQUE REFERENCES movements,
    created_movement boolean NOT NULL,
    request_key uuid NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS card_recurring (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    card_id bigint NOT NULL REFERENCES cards,
    description text NOT NULL,
    category text NOT NULL,
    starts_on date NOT NULL,
    frequency text NOT NULL CHECK (frequency IN ('weekly','monthly','quarterly','yearly')),
    cents bigint CHECK (cents > 0)
);
ALTER TABLE card_recurring ADD COLUMN IF NOT EXISTS ends_before date;
ALTER TABLE card_charges ADD COLUMN IF NOT EXISTS recurring_id bigint REFERENCES card_recurring;
ALTER TABLE card_charges ADD COLUMN IF NOT EXISTS occurrence_on date;
CREATE UNIQUE INDEX IF NOT EXISTS card_charge_occurrence
    ON card_charges (recurring_id, occurrence_on);

CREATE INDEX IF NOT EXISTS card_charges_statement_idx ON card_charges (statement_id);
CREATE INDEX IF NOT EXISTS card_payments_statement_idx ON card_payments (statement_id);
CREATE INDEX IF NOT EXISTS card_recurring_card_idx ON card_recurring (card_id);

CREATE TABLE IF NOT EXISTS card_cycle_rules (
    card_id bigint NOT NULL REFERENCES cards,
    effective_month date NOT NULL CHECK (extract(day FROM effective_month) = 1),
    close_day integer NOT NULL CHECK (close_day BETWEEN 1 AND 31),
    due_day integer NOT NULL CHECK (due_day BETWEEN 1 AND 31),
    PRIMARY KEY (card_id, effective_month)
);

CREATE TABLE IF NOT EXISTS property_cash_links (
    property_key text NOT NULL,
    contract_on date NOT NULL,
    installment_group integer NOT NULL,
    installment_number integer NOT NULL,
    movement_id bigint NOT NULL UNIQUE REFERENCES movements,
    PRIMARY KEY (property_key, contract_on, installment_group, installment_number)
);

CREATE TABLE IF NOT EXISTS property_due (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    property_key text NOT NULL,
    contract_on date NOT NULL,
    installment_group integer NOT NULL CHECK (installment_group > 0),
    installment_number integer NOT NULL CHECK (installment_number > 0),
    due_on date NOT NULL,
    expected_cents bigint CHECK (expected_cents > 0),
    account_id bigint NOT NULL REFERENCES accounts,
    reserved_cents bigint NOT NULL DEFAULT 0 CHECK (reserved_cents >= 0),
    UNIQUE (property_key, contract_on, installment_group, installment_number)
);

CREATE TABLE IF NOT EXISTS property_due_payments (
    due_id bigint NOT NULL REFERENCES property_due,
    movement_id bigint PRIMARY KEY REFERENCES movements
);
CREATE INDEX IF NOT EXISTS property_due_payments_due_idx ON property_due_payments (due_id);

CREATE TABLE IF NOT EXISTS property_valuations (
    property_key text NOT NULL,
    contract_on date NOT NULL,
    valued_on date NOT NULL,
    value_cents bigint NOT NULL CHECK (value_cents > 0),
    source text NOT NULL,
    PRIMARY KEY (property_key, contract_on, valued_on)
);

CREATE TABLE IF NOT EXISTS remittances (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    reference text NOT NULL UNIQUE,
    source text NOT NULL,
    target_id bigint NOT NULL REFERENCES accounts,
    debit_id bigint NOT NULL UNIQUE REFERENCES movements,
    credit_id bigint UNIQUE REFERENCES movements,
    fee_id bigint UNIQUE REFERENCES movements
);

CREATE TABLE IF NOT EXISTS property_payment_components (
    property_key text NOT NULL,
    contract_on date NOT NULL,
    installment_group integer NOT NULL,
    installment_number integer NOT NULL,
    principal_cents bigint NOT NULL CHECK (principal_cents >= 0),
    interest_cents bigint NOT NULL CHECK (interest_cents >= 0),
    charges_cents bigint NOT NULL CHECK (charges_cents >= 0),
    PRIMARY KEY (property_key, contract_on, installment_group, installment_number)
);

ALTER TABLE remittances ADD COLUMN IF NOT EXISTS quoted_rate numeric(14,8) CHECK (quoted_rate > 0);
ALTER TABLE property_valuations ADD COLUMN IF NOT EXISTS share_percent numeric(6,3)
    NOT NULL DEFAULT 100 CHECK (share_percent > 0 AND share_percent <= 100);

ALTER TABLE property_due ADD COLUMN IF NOT EXISTS estimate_as_of date;

CREATE TABLE IF NOT EXISTS property_remittance_plans (
    property_key text NOT NULL,
    contract_on date NOT NULL,
    installment_group integer NOT NULL CHECK (installment_group > 0),
    starts_on date NOT NULL,
    origin_id bigint NOT NULL REFERENCES accounts,
    intermediary_id bigint NOT NULL REFERENCES accounts,
    euro_cents bigint NOT NULL CHECK (euro_cents > 0),
    reference_rate numeric(14,8) NOT NULL CHECK (reference_rate > 0),
    reference_on date NOT NULL,
    lead_days integer NOT NULL CHECK (lead_days BETWEEN 0 AND 15),
    CHECK (origin_id <> intermediary_id),
    PRIMARY KEY (property_key, contract_on, installment_group)
);

ALTER TABLE remittances ADD COLUMN IF NOT EXISTS property_due_id bigint REFERENCES property_due;
CREATE UNIQUE INDEX IF NOT EXISTS remittances_property_due_idx ON remittances (property_due_id);
