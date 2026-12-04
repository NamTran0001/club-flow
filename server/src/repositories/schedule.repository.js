import { getPool } from '../config/database.js';

// All schedule writers take this lock before reading reservations. It makes
// checks and writes across different campaigns atomic with respect to each other.
async function lockScheduleReservations(client) {
  await client.query('SELECT pg_advisory_xact_lock($1::bigint)', ['734825190123']);
}

async function listOtherReservations(client, campaignId, start, end) {
  const { rows } = await client.query(
    `SELECT i.id, i.campaign_id, i.interviewer_id, i.room_id,
            i.start_time, i.end_time
     FROM interviews AS i
     WHERE i.campaign_id <> $1
       AND i.start_time IS NOT NULL AND i.end_time IS NOT NULL
       AND i.start_time < $3 AND $2 < i.end_time`,
    [campaignId, start, end]
  );
  return rows;
}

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
    await lockScheduleReservations(client);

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

    const otherReservations = await listOtherReservations(
      client,
      campaignId,
      new Date(`${settings.date}T${settings.startTime}:00+07:00`),
      new Date(`${settings.date}T${settings.endTime}:00+07:00`)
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
      otherReservations,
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

export async function updateDraftScheduleEntry(
  campaignId,
  entryId,
  validateAndBuild,
  applicationId = null
) {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');
    await lockScheduleReservations(client);

    // Lock in the same order as schedule generation.
    const { rows: campaigns } = await client.query(
      'SELECT id, status FROM campaigns WHERE id = $1 FOR UPDATE',
      [campaignId]
    );

    const { rows: schedules } = await client.query(
      `SELECT campaign_id,
              TO_CHAR(interview_date, 'YYYY-MM-DD') AS date,
              TO_CHAR(start_time, 'HH24:MI') AS window_start,
              TO_CHAR(end_time, 'HH24:MI') AS window_end,
              slot_duration, status
       FROM schedules
       WHERE campaign_id = $1
       FOR UPDATE`,
      [campaignId]
    );

    const { rows: applications } = applicationId
      ? await client.query(
          `SELECT id, campaign_id, status, applicant_id,
                  position_id, availability_slot_ids
           FROM applications
           WHERE id = $1`,
          [applicationId]
        )
      : { rows: [] };

    const { rows: entries } = await client.query(
      `SELECT i.id, i.application_id, i.interviewer_id, i.room_id,
              i.start_time, i.end_time, i.status,
              a.applicant_id, a.position_id, a.availability_slot_ids
       FROM interviews AS i
       JOIN applications AS a ON a.id = i.application_id
       WHERE i.campaign_id = $1
         AND (
           ($2::text IS NOT NULL AND i.id = $2)
           OR ($3::text IS NOT NULL AND i.application_id = $3)
         )`,
      [campaignId, entryId, applicationId]
    );

    const { rows: slots } = await client.query(
      `SELECT id, start_time, end_time
       FROM slots
       WHERE campaign_id = $1`,
      [campaignId]
    );

    const { rows: assignments } = await client.query(
      `SELECT ip.interviewer_id, ip.position_id
       FROM interviewer_positions AS ip
       JOIN users AS u ON u.id = ip.interviewer_id
       WHERE ip.campaign_id = $1
         AND u.role = 'INTERVIEWER'
         AND u.is_active = TRUE`,
      [campaignId]
    );

    const { rows: availability } = await client.query(
      `SELECT interviewer_id, start_time, end_time
       FROM interviewer_availability
       WHERE campaign_id = $1 AND is_available = TRUE`,
      [campaignId]
    );

    const { rows: rooms } = await client.query(
      'SELECT id FROM rooms',
    );

    const currentEntryId = entries[0]?.id ?? entryId;
    const { rows: sameCampaignEntries } = await client.query(
      `SELECT i.id, i.campaign_id, i.interviewer_id, i.room_id,
              i.start_time, i.end_time, a.applicant_id
       FROM interviews AS i
       JOIN applications AS a ON a.id = i.application_id
       WHERE i.campaign_id = $1
         AND ($2::text IS NULL OR i.id <> $2)`,
      [campaignId, currentEntryId]
    );

    const otherReservations = schedules[0]
      ? await listOtherReservations(
          client,
          campaignId,
          new Date(`${schedules[0].date}T${schedules[0].window_start}:00+07:00`),
          new Date(`${schedules[0].date}T${schedules[0].window_end}:00+07:00`)
        )
      : [];
    const otherEntries = [...sameCampaignEntries, ...otherReservations];

    // Validation must finish before the first write to interviews.
    const proposed = validateAndBuild({
      campaign: campaigns[0] ?? null,
      schedule: schedules[0] ?? null,
      entry: entries[0] ?? null,
      application: applications[0] ?? null,
      slots,
      assignments,
      availability,
      rooms,
      otherEntries,
    });

    if (entries[0]) {
      await client.query(
        `UPDATE interviews
         SET interviewer_id = $3,
             room_id = $4,
             start_time = $5,
             end_time = $6,
             status = 'PROPOSED',
             reason = NULL
         WHERE campaign_id = $1 AND id = $2`,
        [
          campaignId,
          entries[0].id,
          proposed.interviewerId,
          proposed.roomId,
          proposed.startTime,
          proposed.endTime,
        ]
      );
    } else {
      const newId = `interview_${applicationId.replace(/^application_/, '')}`;

      await client.query(
        `INSERT INTO interviews
         (id, campaign_id, application_id, interviewer_id,
          room_id, start_time, end_time, status, reason)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'PROPOSED', NULL)`,
        [
          newId,
          campaignId,
          applicationId,
          proposed.interviewerId,
          proposed.roomId,
          proposed.startTime,
          proposed.endTime,
        ]
      );
    }

    // Recalculate conflict statuses for all draft entries after the change.
    await client.query(
      `UPDATE interviews AS current
       SET status = CASE
         WHEN EXISTS (
           SELECT 1
           FROM interviews AS other
           JOIN applications AS other_application
             ON other_application.id = other.application_id
           JOIN applications AS current_application
             ON current_application.id = current.application_id
           WHERE other.id <> current.id
             AND other.start_time < current.end_time
             AND current.start_time < other.end_time
             AND (
               (other.campaign_id = current.campaign_id AND
                other_application.applicant_id = current_application.applicant_id)
               OR other.interviewer_id = current.interviewer_id
               OR other.room_id = current.room_id
             )
         ) THEN 'CONFLICT'
         ELSE 'PROPOSED'
       END
       WHERE current.campaign_id = $1
         AND current.status IN ('PROPOSED', 'CONFLICT')`,
      [campaignId]
    );

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function saveDraftSchedule(campaignId, validate) {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');

    const { rows: campaigns } = await client.query(
      'SELECT id, status FROM campaigns WHERE id = $1 FOR UPDATE',
      [campaignId]
    );

    const { rows: schedules } = await client.query(
      'SELECT status FROM schedules WHERE campaign_id = $1 FOR UPDATE',
      [campaignId]
    );

    validate({
      campaign: campaigns[0] ?? null,
      schedule: schedules[0] ?? null,
    });

    const { rows } = await client.query(
      `UPDATE schedules
       SET updated_at = NOW()
       WHERE campaign_id = $1
       RETURNING updated_at`,
      [campaignId]
    );

    await client.query('COMMIT');
    return rows[0].updated_at;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function confirmCampaignSchedule(campaignId, validate) {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');
    await lockScheduleReservations(client);

    const { rows: campaigns } = await client.query(
      `SELECT id, status,
              TO_CHAR(interview_date, 'YYYY-MM-DD') AS interview_date
       FROM campaigns WHERE id = $1 FOR UPDATE`,
      [campaignId]
    );

    const { rows: schedules } = await client.query(
      `SELECT campaign_id, status,
              TO_CHAR(interview_date, 'YYYY-MM-DD') AS date,
              TO_CHAR(start_time, 'HH24:MI') AS window_start,
              TO_CHAR(end_time, 'HH24:MI') AS window_end,
              slot_duration
       FROM schedules
       WHERE campaign_id = $1
       FOR UPDATE`,
      [campaignId]
    );

    const { rows: applications } = await client.query(
      `SELECT id, status, applicant_id, position_id, availability_slot_ids
       FROM applications
       WHERE campaign_id = $1
       ORDER BY id`,
      [campaignId]
    );

    const { rows: interviews } = await client.query(
      `SELECT i.id, i.application_id, i.interviewer_id, i.room_id,
              i.start_time, i.end_time, i.status,
              a.applicant_id, a.position_id, a.status AS application_status,
              a.availability_slot_ids
       FROM interviews AS i
       JOIN applications AS a ON a.id = i.application_id
       WHERE i.campaign_id = $1
       ORDER BY i.id`,
      [campaignId]
    );

    const { rows: slots } = await client.query(
      `SELECT id, start_time, end_time
       FROM slots
       WHERE campaign_id = $1`,
      [campaignId]
    );

    const { rows: assignments } = await client.query(
      `SELECT ip.interviewer_id, ip.position_id
       FROM interviewer_positions AS ip
       JOIN users AS u ON u.id = ip.interviewer_id
       WHERE ip.campaign_id = $1
         AND u.role = 'INTERVIEWER'
         AND u.is_active = TRUE`,
      [campaignId]
    );

    const { rows: availability } = await client.query(
      `SELECT interviewer_id, start_time, end_time
       FROM interviewer_availability
       WHERE campaign_id = $1 AND is_available = TRUE`,
      [campaignId]
    );

    const { rows: rooms } = await client.query(
      'SELECT id FROM rooms'
    );

    const otherReservations = schedules[0]
      ? await listOtherReservations(
          client,
          campaignId,
          new Date(`${schedules[0].date}T${schedules[0].window_start}:00+07:00`),
          new Date(`${schedules[0].date}T${schedules[0].window_end}:00+07:00`)
        )
      : [];

    // Service kiểm tra toàn bộ điều kiện trước khi đổi bất kỳ trạng thái nào.
    validate({
      campaign: campaigns[0] ?? null,
      schedule: schedules[0] ?? null,
      applications,
      interviews,
      slots,
      assignments,
      availability,
      rooms,
      otherReservations,
    });

    await client.query(
      `UPDATE interviews
       SET status = 'CONFIRMED'
       WHERE campaign_id = $1 AND status = 'PROPOSED'`,
      [campaignId]
    );

    await client.query(
      `UPDATE schedules
       SET status = 'CONFIRMED', updated_at = NOW()
       WHERE campaign_id = $1`,
      [campaignId]
    );

    await client.query(
      `UPDATE campaigns
       SET status = 'CONFIRMED', updated_at = NOW()
       WHERE id = $1`,
      [campaignId]
    );

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function completeInterviewEntry(
  campaignId,
  entryId,
  validate
) {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');

    const { rows: campaigns } = await client.query(
      'SELECT id, status FROM campaigns WHERE id = $1 FOR UPDATE',
      [campaignId]
    );

    const { rows: schedules } = await client.query(
      'SELECT status FROM schedules WHERE campaign_id = $1 FOR UPDATE',
      [campaignId]
    );

    const { rows: entries } = await client.query(
      `SELECT id, status, interviewer_id, end_time
       FROM interviews
       WHERE campaign_id = $1 AND id = $2
       FOR UPDATE`,
      [campaignId, entryId]
    );

    validate({
      campaign: campaigns[0] ?? null,
      schedule: schedules[0] ?? null,
      entry: entries[0] ?? null,
    });

    await client.query(
      `UPDATE interviews
       SET status = 'COMPLETED'
       WHERE campaign_id = $1 AND id = $2`,
      [campaignId, entryId]
    );

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
export async function listConfirmedApplicantInterviewRows(applicationIds) {
  if (applicationIds.length === 0) return [];

  const { rows } = await getPool().query(
    `SELECT i.application_id,
            TO_CHAR(s.interview_date, 'YYYY-MM-DD') AS date,
            i.start_time, i.end_time, i.status,
            r.id AS room_id, r.name AS room_name
     FROM interviews AS i
     JOIN schedules AS s ON s.campaign_id = i.campaign_id
     JOIN rooms AS r ON r.id = i.room_id
     WHERE i.application_id = ANY($1::text[])
       AND s.status = 'CONFIRMED'
       AND i.status IN ('CONFIRMED', 'COMPLETED')`,
    [applicationIds]
  );

  return rows;
}

export async function completeCampaignIfReady(campaignId, validate) {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');

    const { rows: campaigns } = await client.query(
      'SELECT id, status FROM campaigns WHERE id = $1 FOR UPDATE',
      [campaignId]
    );

    const { rows: schedules } = await client.query(
      'SELECT status FROM schedules WHERE campaign_id = $1 FOR UPDATE',
      [campaignId]
    );

    const { rows: interviews } = await client.query(
      `SELECT id, application_id, status
       FROM interviews
       WHERE campaign_id = $1
       ORDER BY application_id`,
      [campaignId]
    );

    const { rows: shortlisted } = await client.query(
      `SELECT a.id AS application_id,
              i.id AS interview_id,
              ass.id AS assessment_id,
              r.status AS result_status,
              r.published
       FROM applications AS a
       LEFT JOIN interviews AS i
         ON i.application_id = a.id AND i.campaign_id = $1
       LEFT JOIN assessments AS ass ON ass.interview_id = i.id
       LEFT JOIN results AS r ON r.application_id = a.id
       WHERE a.campaign_id = $1
         AND a.status = 'SHORTLISTED'
       ORDER BY a.id`,
      [campaignId]
    );

    // Service kiểm tra toàn bộ điều kiện trước khi đổi campaign.
    validate({
      campaign: campaigns[0] ?? null,
      schedule: schedules[0] ?? null,
      interviews,
      shortlisted,
    });

    await client.query(
      `UPDATE campaigns
       SET status = 'COMPLETED', updated_at = NOW()
       WHERE id = $1`,
      [campaignId]
    );

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
