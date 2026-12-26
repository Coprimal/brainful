-- Since when "How to play" is open over a running puzzle of the IQ test: its
-- clock stands. The next request moves started_at on by that time, and this is
-- NULL again.
ALTER TABLE iq_puzzles ADD COLUMN paused_at INTEGER;
