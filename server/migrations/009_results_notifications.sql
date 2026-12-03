CREATE TABLE IF NOT EXISTS results (
    application_id TEXT PRIMARY KEY
        REFERENCES applications(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('PASS', 'FAIL')),
    published BOOLEAN NOT NULL DEFAULT FALSE,
    decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    published_at TIMESTAMPTZ,
    CONSTRAINT results_publication_consistent CHECK (
        (published = FALSE AND published_at IS NULL)
        OR
        (published = TRUE AND published_at IS NOT NULL)
    )
);

CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    application_id TEXT NOT NULL UNIQUE
        REFERENCES results(application_id) ON DELETE CASCADE,
    applicant_id TEXT NOT NULL REFERENCES users(id),
    type TEXT NOT NULL CHECK (type = 'RESULT_PUBLISHED'),
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_applicant_created
    ON notifications(applicant_id, created_at DESC);