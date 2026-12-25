-- Optional editable career-stat overrides. NULL means calculate from match records.
ALTER TABLE players ADD COLUMN IF NOT EXISTS career_matches_played INTEGER CHECK (career_matches_played IS NULL OR career_matches_played >= 0);
ALTER TABLE players ADD COLUMN IF NOT EXISTS career_total_runs INTEGER CHECK (career_total_runs IS NULL OR career_total_runs >= 0);
ALTER TABLE players ADD COLUMN IF NOT EXISTS career_total_balls_faced INTEGER CHECK (career_total_balls_faced IS NULL OR career_total_balls_faced >= 0);
ALTER TABLE players ADD COLUMN IF NOT EXISTS career_strike_rate NUMERIC(8,2) CHECK (career_strike_rate IS NULL OR career_strike_rate >= 0);
ALTER TABLE players ADD COLUMN IF NOT EXISTS career_total_fours INTEGER CHECK (career_total_fours IS NULL OR career_total_fours >= 0);
ALTER TABLE players ADD COLUMN IF NOT EXISTS career_total_sixes INTEGER CHECK (career_total_sixes IS NULL OR career_total_sixes >= 0);
ALTER TABLE players ADD COLUMN IF NOT EXISTS career_total_wickets INTEGER CHECK (career_total_wickets IS NULL OR career_total_wickets >= 0);
ALTER TABLE players ADD COLUMN IF NOT EXISTS career_total_runs_conceded INTEGER CHECK (career_total_runs_conceded IS NULL OR career_total_runs_conceded >= 0);
ALTER TABLE players ADD COLUMN IF NOT EXISTS career_total_catches INTEGER CHECK (career_total_catches IS NULL OR career_total_catches >= 0);
ALTER TABLE players ADD COLUMN IF NOT EXISTS career_total_run_outs INTEGER CHECK (career_total_run_outs IS NULL OR career_total_run_outs >= 0);
ALTER TABLE players ADD COLUMN IF NOT EXISTS career_total_stumpings INTEGER CHECK (career_total_stumpings IS NULL OR career_total_stumpings >= 0);
