-- ClubFlow schema migration 003
-- Positions table (belongs to a campaign)
CREATE TABLE IF NOT EXISTS positions (
    id TEXT PRIMARY KEY,
    campaign_id TEXT NOT NULL REFERENCES campaigns(id),
    name VARCHAR(255) NOT NULL,
    department VARCHAR(255) NOT NULL,
    quota INTEGER NOT NULL CHECK (quota >= 1),
    description TEXT NOT NULL DEFAULT '',
    requirements TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_positions_campaign_id ON positions(campaign_id);
