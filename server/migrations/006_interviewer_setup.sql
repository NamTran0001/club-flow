-- Rooms used for interviews.
CREATE TABLE rooms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT ''
);

-- Which interviewer can interview for which position in a campaign.
CREATE TABLE interviewer_positions (
    interviewer_id TEXT NOT NULL REFERENCES users(id),
    campaign_id TEXT NOT NULL REFERENCES campaigns(id),
    position_id TEXT NOT NULL REFERENCES positions(id),
    PRIMARY KEY (interviewer_id, campaign_id, position_id)
);

CREATE INDEX idx_interviewer_positions_campaign_position
    ON interviewer_positions(campaign_id, position_id);

-- Intervals in which an interviewer is available.
CREATE TABLE interviewer_availability (
    id TEXT PRIMARY KEY,
    interviewer_id TEXT NOT NULL REFERENCES users(id),
    campaign_id TEXT NOT NULL REFERENCES campaigns(id),
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT ck_interviewer_availability_time
        CHECK (start_time < end_time)
);

CREATE INDEX idx_interviewer_availability_campaign_interviewer
    ON interviewer_availability(campaign_id, interviewer_id);