-- Editable player profile metadata; safe to apply repeatedly.
ALTER TABLE players ADD COLUMN IF NOT EXISTS country TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS batting_hand TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS bowling_arm TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS bowling_type TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS bowling_action TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS jersey_number INTEGER;
