-- PostgreSQL schema; requires authenticated server API and migration review.
CREATE TABLE profiles (id uuid PRIMARY KEY, display_name text NOT NULL CHECK(length(display_name) BETWEEN 1 AND 40), referral_code text UNIQUE NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE markets (id text PRIMARY KEY, city text NOT NULL, question text NOT NULL, closes_at timestamptz NOT NULL, status text NOT NULL CHECK(status IN ('OPEN','CLOSED','SETTLED','VOID')), outcome text CHECK(outcome IN ('YES','NO')), verification_ref text, CHECK(status <> 'SETTLED' OR (outcome IS NOT NULL AND verification_ref IS NOT NULL)));
CREATE TABLE predictions (user_id uuid REFERENCES profiles(id), market_id text REFERENCES markets(id), choice text NOT NULL CHECK(choice IN ('YES','NO')), created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,market_id));
CREATE TABLE referrals (referred_id uuid PRIMARY KEY REFERENCES profiles(id), referrer_id uuid NOT NULL REFERENCES profiles(id), created_at timestamptz NOT NULL DEFAULT now(), CHECK(referred_id <> referrer_id));
CREATE TABLE xp_events (event_key text PRIMARY KEY, user_id uuid NOT NULL REFERENCES profiles(id), xp integer NOT NULL CHECK(xp > 0), created_at timestamptz NOT NULL DEFAULT now());
CREATE VIEW xp_leaderboard AS SELECT p.id,p.display_name,COALESCE(SUM(e.xp),0) AS xp FROM profiles p LEFT JOIN xp_events e ON e.user_id=p.id GROUP BY p.id,p.display_name;
CREATE VIEW community_builders AS SELECT p.id,p.display_name,COUNT(r.referred_id) FILTER (WHERE EXISTS (SELECT 1 FROM predictions q WHERE q.user_id=r.referred_id)) AS active_referrals FROM profiles p LEFT JOIN referrals r ON r.referrer_id=p.id GROUP BY p.id,p.display_name;
CREATE INDEX xp_events_user_idx ON xp_events(user_id);
-- Server must enforce closing times, referral eligibility and atomic event insertion.
-- Do not grant direct client write access to these tables.
