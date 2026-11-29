-- Apply after schema.sql. Server-only access.
CREATE TABLE wallet_identities (
 address text PRIMARY KEY CHECK(address ~ '^0x[0-9a-f]{40}$'),
 user_id uuid UNIQUE NOT NULL REFERENCES profiles(id)
);
CREATE TABLE login_challenges (
 nonce text PRIMARY KEY,
 message text NOT NULL,
 expires_at timestamptz NOT NULL
);
CREATE TABLE login_sessions (
 token_hash text PRIMARY KEY,
 user_id uuid NOT NULL REFERENCES profiles(id),
 expires_at timestamptz NOT NULL
);
CREATE INDEX login_sessions_expiry ON login_sessions(expires_at);
-- Consume a challenge atomically using DELETE ... WHERE nonce=$1 AND expires_at>clock_timestamp() RETURNING nonce.
-- Store only hashed random session tokens; send raw tokens in Secure HttpOnly SameSite cookies.
-- Create profile and wallet identity in one transaction; handle concurrent sign-ins.
-- No balances, financial permissions or private keys are stored.
