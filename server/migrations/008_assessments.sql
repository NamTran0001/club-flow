CREATE TABLE IF NOT EXISTS assessments (
    id TEXT PRIMARY KEY,
    interview_id TEXT NOT NULL UNIQUE
        REFERENCES interviews(id) ON DELETE CASCADE,
    score INTEGER NOT NULL CHECK (score BETWEEN 1 AND 5),
    recommendation TEXT NOT NULL
        CHECK (recommendation IN ('PASS', 'FAIL')),
    comments TEXT NOT NULL DEFAULT ''
        CHECK (char_length(comments) <= 1000),
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);