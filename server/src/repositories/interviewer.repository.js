import { randomUUID } from 'node:crypto';
import { getPool } from '../config/database.js';

export async function listInterviewerRows() {
  const { rows } = await getPool().query(
    `SELECT id, full_name, email, role
     FROM users
     WHERE role = $1
     ORDER BY id`,
    ['INTERVIEWER']
  );

  return rows;
}

export async function listPositionAssignmentRows(campaignId) {
  const { rows } = await getPool().query(
    `SELECT interviewer_id, campaign_id, position_id
     FROM interviewer_positions
     WHERE ($1::text IS NULL OR campaign_id = $1)
     ORDER BY interviewer_id, campaign_id, position_id`,
    [campaignId ?? null]
  );

  return rows;
}

async function replaceForCampaign(campaignId, writeRows) {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');

    // Lock campaign so two replacements cannot run over each other.
    const { rows } = await client.query(
      'SELECT status FROM campaigns WHERE id = $1 FOR UPDATE',
      [campaignId]
    );

    if (rows.length === 0) {
      const error = new Error('Campaign not found');
      error.status = 404;
      error.code = 'CAMPAIGN_NOT_FOUND';
      throw error;
    }

    if (['CONFIRMED', 'COMPLETED'].includes(rows[0].status)) {
      const error = new Error('Campaign is locked');
      error.status = 409;
      error.code = 'CAMPAIGN_LOCKED';
      throw error;
    }

    const result = await writeRows(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function replacePositionAssignments(interviewerId, campaignId, positionIds) {
  return replaceForCampaign(campaignId, async (client) => {
    await client.query(
      `DELETE FROM interviewer_positions
       WHERE interviewer_id = $1 AND campaign_id = $2`,
      [interviewerId, campaignId]
    );

    for (const positionId of positionIds) {
      await client.query(
        `INSERT INTO interviewer_positions
         (interviewer_id, campaign_id, position_id)
         VALUES ($1, $2, $3)`,
        [interviewerId, campaignId, positionId]
      );
    }

    return positionIds;
  });
}

export async function replaceAvailability(interviewerId, campaignId, slots) {
  return replaceForCampaign(campaignId, async (client) => {
    await client.query(
      `DELETE FROM interviewer_availability
       WHERE interviewer_id = $1 AND campaign_id = $2`,
      [interviewerId, campaignId]
    );

    const saved = [];

    for (const slot of slots) {
      const id = `availability_${randomUUID()}`;
      const { rows } = await client.query(
        `INSERT INTO interviewer_availability
         (id, interviewer_id, campaign_id, start_time, end_time, is_available)
         VALUES ($1, $2, $3, $4, $5, TRUE)
         RETURNING id, start_time, end_time`,
        [id, interviewerId, campaignId, slot.startTime, slot.endTime]
      );

      saved.push({
        id: rows[0].id,
        startTime: rows[0].start_time.toISOString(),
        endTime: rows[0].end_time.toISOString(),
      });
    }

    return saved;
  });
}

export async function listMyAssignmentDetails(interviewerId) {
  const { rows } = await getPool().query(
    `SELECT ip.campaign_id, c.name AS campaign_name,
            p.id AS position_id, p.name AS position_name,
            p.department
     FROM interviewer_positions ip
     JOIN campaigns c ON c.id = ip.campaign_id
     JOIN positions p ON p.id = ip.position_id
     WHERE ip.interviewer_id = $1
     ORDER BY ip.campaign_id, p.id`,
    [interviewerId]
  );

  return rows;
}

export async function listAvailabilityRows(interviewerId, campaignId) {
  const { rows } = await getPool().query(
    `SELECT id, interviewer_id, campaign_id,
            start_time, end_time, is_available
     FROM interviewer_availability
     WHERE interviewer_id = $1
       AND ($2::text IS NULL OR campaign_id = $2)
     ORDER BY start_time, id`,
    [interviewerId, campaignId ?? null]
  );

  return rows;
}

export async function findActiveCampaignId() {
  const { rows } = await getPool().query(
    `SELECT id
     FROM campaigns
     WHERE status IN ('OPEN', 'CLOSED', 'CONFIRMED')
     ORDER BY interview_date DESC
     LIMIT 1`
  );

  return rows[0]?.id ?? null;
}