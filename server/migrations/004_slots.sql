-- ClubFlow schema migration 004
-- Interview slots table (belongs to a campaign)
CREATE TABLE IF NOT EXISTS slots (
    id TEXT PRIMARY KEY,
    campaign_id TEXT NOT NULL REFERENCES campaigns(id),
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_slots_campaign_id ON slots(campaign_id);
