-- Apply after schema.sql. No real money or blockchain transactions.
CREATE TABLE shadow_events (
 event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 event_key text UNIQUE NOT NULL,
 market_id text NOT NULL,
 event_type text NOT NULL CHECK(event_type IN ('prediction','settlement')),
 payload jsonb NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE shadow_replay_runs (
 run_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 configuration jsonb NOT NULL,
 last_event_id bigint NOT NULL DEFAULT 0,
 results jsonb NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL DEFAULT now()
);
-- Capture accepted predictions and verified outcomes using stable event keys.
-- Replay independently; never perform real transfers.
-- Cursor processing must account for concurrent transaction commit ordering:
-- use per-run processed event keys rather than relying solely on a high-water mark.
CREATE TABLE shadow_processed_events (
 run_id bigint REFERENCES shadow_replay_runs(run_id),
 event_id bigint REFERENCES shadow_events(event_id),
 PRIMARY KEY(run_id,event_id)
);
