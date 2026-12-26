-- How long a puzzle's clock has stood in all: src/worker/iq.ts has the most.
ALTER TABLE iq_puzzles ADD COLUMN paused_ms INTEGER NOT NULL DEFAULT 0;
