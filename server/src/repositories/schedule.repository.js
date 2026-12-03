import { getPool } from '../config/database.js';

export async function findScheduleByCampaign(campaignId) {
  const { rows } = await getPool().query(
    `SELECT campaign_id,
            TO_CHAR(interview_date, 'YYYY-MM-DD') AS date,
            TO_CHAR(start_time, 'HH24:MI') AS window_start,
            TO_CHAR(end_time, 'HH24:MI') AS window_end,
            slot_duration, status
     FROM schedules
     WHERE campaign_id = $1`,
    [campaignId]
  );

  return rows[0] ?? null;
}

export async function listScheduleEntryRows(campaignId) {
  const { rows } = await getPool().query(
    `SELECT i.id, i.application_id, i.interviewer_id, i.room_id,
            i.start_time, i.end_time, i.status, i.reason,
            a.applicant_id, a.full_name AS applicant_name,
            a.position_id, p.name AS position_name,
            u.full_name AS interviewer_name,
            r.name AS room_name
     FROM interviews i
     JOIN applications a ON a.id = i.application_id
     JOIN positions p ON p.id = a.position_id
     LEFT JOIN users u ON u.id = i.interviewer_id
     LEFT JOIN rooms r ON r.id = i.room_id
     WHERE i.campaign_id = $1
     ORDER BY i.id`,
    [campaignId]
  );

  return rows;
}

export async function replaceDraftSchedule(campaignId, settings, buildEntries) {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');

    const { rows: campaigns } = await client.query(
      `SELECT id, status,
              TO_CHAR(interview_date, 'YYYY-MM-DD') AS interview_date
       FROM campaigns
       WHERE id = $1
       FOR UPDATE`,
      [campaignId]
    );

    const { rows: existingSchedules } = await client.query(
      'SELECT status FROM schedules WHERE campaign_id = $1 FOR UPDATE',
      [campaignId]
    );

    const { rows: applications } = await client.query(
      `SELECT id, applicant_id, position_id, availability_slot_ids
       FROM applications
       WHERE campaign_id = $1 AND status = 'SHORTLISTED'
       ORDER BY id`,
      [campaignId]
    );

    const { rows: slots } = await client.query(
      `SELECT id, start_time, end_time
       FROM slots
       WHERE campaign_id = $1
       ORDER BY start_time, id`,
      [campaignId]
    );

    const { rows: assignments } = await client.query(
      `SELECT ip.interviewer_id, ip.position_id
       FROM interviewer_positions ip
       JOIN users u ON u.id = ip.interviewer_id
       WHERE ip.campaign_id = $1
         AND u.role = 'INTERVIEWER'
         AND u.is_active = TRUE
       ORDER BY ip.interviewer_id`,
      [campaignId]
    );

    const { rows: availability } = await client.query(
      `SELECT interviewer_id, start_time, end_time
       FROM interviewer_availability
       WHERE campaign_id = $1 AND is_available = TRUE
       ORDER BY start_time`,
      [campaignId]
    );

    const { rows: rooms } = await client.query(
      'SELECT id FROM rooms ORDER BY id'
    );

    // Business rules and assignment choices live in the service callback.
    const entries = buildEntries({
      campaign: campaigns[0] ?? null,
      existingStatus: existingSchedules[0]?.status ?? null,
      applications,
      slots,
      assignments,
      availability,
      rooms,
    });

    await client.query(
      `INSERT INTO schedules
       (campaign_id, interview_date, start_time, end_time,
        slot_duration, status)
       VALUES ($1, $2, $3, $4, $5, 'DRAFT')
       ON CONFLICT (campaign_id) DO UPDATE
       SET interview_date = EXCLUDED.interview_date,
           start_time = EXCLUDED.start_time,
           end_time = EXCLUDED.end_time,
           slot_duration = EXCLUDED.slot_duration,
           status = 'DRAFT',
           updated_at = NOW()`,
      [
        campaignId,
        settings.date,
        settings.startTime,
        settings.endTime,
        settings.slotDuration,
      ]
    );

    // Regenerating replaces draft entries; UNIQUE(application_id) stays safe.
    await client.query(
      'DELETE FROM interviews WHERE campaign_id = $1',
      [campaignId]
    );

    for (const entry of entries) {
      await client.query(
        `INSERT INTO interviews
         (id, campaign_id, application_id, interviewer_id,
          room_id, start_time, end_time, status, reason)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          entry.id,
          campaignId,
          entry.applicationId,
          entry.interviewerId,
          entry.roomId,
          entry.startTime,
          entry.endTime,
          entry.status,
          entry.reason,
        ]
      );
    }

    await client.query('COMMIT');
    return entries;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}