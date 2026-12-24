-- Cricket Score Bug integration.
-- Safe to run more than once. Existing manually-managed records are retained.
ALTER TABLE players ADD COLUMN IF NOT EXISTS external_source TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS external_id TEXT;
ALTER TABLE teams ADD COLUMN IF NOT EXISTS external_source TEXT;
ALTER TABLE teams ADD COLUMN IF NOT EXISTS external_id TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS external_source TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS external_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_players_external_identity
  ON players (external_source, external_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_teams_external_identity
  ON teams (external_source, external_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_matches_external_identity
  ON matches (external_source, external_id);

-- Cricket balls are stored as a decimal fraction of an over (e.g. 8 balls = 1.33).
ALTER TABLE manual_performances
  ALTER COLUMN overs_bowled TYPE NUMERIC(6,2)
  USING overs_bowled::NUMERIC(6,2);

CREATE INDEX IF NOT EXISTS idx_integration_events_source_received
  ON integration_events (source, received_at DESC);
