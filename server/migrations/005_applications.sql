-- ClubFlow schema migration 005
-- Applications table
CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY,
    campaign_id TEXT NOT NULL REFERENCES campaigns(id),
    position_id TEXT NOT NULL REFERENCES positions(id),
    applicant_id TEXT NOT NULL REFERENCES users(id),
    student_id VARCHAR(20) NOT NULL,
    full_name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NOT NULL,
    cv_file_name VARCHAR(255) NOT NULL,
    cv_size_bytes INTEGER NOT NULL,
    cv_storage_name VARCHAR(255) NOT NULL,
    motivation_statement TEXT NOT NULL,
    availability_slot_ids JSONB NOT NULL DEFAULT '[]',
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'SHORTLISTED', 'REJECTED')),
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    internal_notes TEXT NOT NULL DEFAULT '',
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- One application per applicant per position in a campaign (rule R3).
CREATE UNIQUE INDEX uq_applications_campaign_position_applicant
    ON applications(campaign_id, position_id, applicant_id);

CREATE INDEX idx_applications_applicant_id ON applications(applicant_id);
CREATE INDEX idx_applications_campaign_id ON applications(campaign_id);
CREATE INDEX idx_applications_status ON applications(status);
