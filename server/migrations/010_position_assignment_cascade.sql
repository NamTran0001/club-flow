ALTER TABLE interviewer_positions
    DROP CONSTRAINT interviewer_positions_position_id_fkey;

ALTER TABLE interviewer_positions
    ADD CONSTRAINT interviewer_positions_position_id_fkey
    FOREIGN KEY (position_id)
    REFERENCES positions(id)
    ON DELETE CASCADE;