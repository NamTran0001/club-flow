-- One schedule per recruitment campaign.
CREATE TABLE schedules (
    campaign_id TEXT PRIMARY KEY REFERENCES campaigns(id),
    interview_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    slot_duration INTEGER NOT NULL
        CHECK (slot_duration IN (15, 20, 30)),
    status TEXT NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'CONFIRMED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_schedules_window CHECK (start_time < end_time)
);

-- One interview entry per application.
CREATE TABLE interviews (
    id TEXT PRIMARY KEY,
    campaign_id TEXT NOT NULL REFERENCES schedules(campaign_id),
    application_id TEXT NOT NULL UNIQUE REFERENCES applications(id),
    interviewer_id TEXT REFERENCES users(id),
    room_id TEXT REFERENCES rooms(id),
    start_time TIMESTAMPTZ,
    end_time TIMESTAMPTZ,
    status TEXT NOT NULL
        CHECK (status IN (
            'PROPOSED',
            'UNASSIGNED',
            'CONFLICT',
            'CONFIRMED',
            'COMPLETED'
        )),
    reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT ck_interviews_time
        CHECK (
            start_time IS NULL
            OR end_time IS NULL
            OR start_time < end_time
        ),

    CONSTRAINT ck_interviews_assignment
        CHECK (
            (
                status = 'UNASSIGNED'
                AND interviewer_id IS NULL
                AND room_id IS NULL
                AND start_time IS NULL
                AND end_time IS NULL
                AND NULLIF(TRIM(reason), '') IS NOT NULL
            )
            OR
            (
                status <> 'UNASSIGNED'
                AND interviewer_id IS NOT NULL
                AND room_id IS NOT NULL
                AND start_time IS NOT NULL
                AND end_time IS NOT NULL
            )
        )
);

CREATE INDEX idx_interviews_campaign_status
    ON interviews(campaign_id, status);

CREATE INDEX idx_interviews_interviewer_time
    ON interviews(interviewer_id, start_time, end_time);

CREATE INDEX idx_interviews_room_time
    ON interviews(room_id, start_time, end_time);