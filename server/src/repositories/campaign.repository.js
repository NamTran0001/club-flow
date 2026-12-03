// Campaign repository. Parameterized SQL only.
import { getPool } from '../config/database.js';

export async function findCampaignById(id) {
  const { rows } = await getPool().query(
    `SELECT id, name, club_name, description, instructions, status,
            application_start_date, application_end_date, interview_date,
            created_at, updated_at
     FROM campaigns WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
}

export async function listCampaigns({ status, page, limit, publicOnly = false }) {
  const values = [];
  let conditions = [];
  let i = 1;

  // Public visibility: only OPEN or CONFIRMED campaigns are visible to
  // visitors. Authenticated Executives may see every campaign.
  if (publicOnly) {
    conditions.push(`status IN ('OPEN', 'CONFIRMED')`);
  }

  if (status) {
    if (!['DRAFT', 'OPEN', 'CLOSED', 'CONFIRMED', 'COMPLETED'].includes(status)) {
      const error = new Error('Invalid status filter');
      error.status = 400;
      error.code = 'VALIDATION_ERROR';
      error.details = { status: 'Must be DRAFT, OPEN, CLOSED, CONFIRMED or COMPLETED' };
      throw error;
    }
    conditions.push(`status = $${i}`);
    values.push(status);
    i += 1;
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const countQuery = `SELECT COUNT(*)::int FROM campaigns ${where}`;
  const { rows: countRows } = await getPool().query(countQuery, values);
  const totalItems = countRows[0].count;

  const offset = (page - 1) * limit;
  const dataValues = [...values, limit, offset];
  const { rows } = await getPool().query(
    `SELECT id, name, club_name, description, instructions, status,
            application_start_date, application_end_date, interview_date,
            created_at, updated_at
     FROM campaigns ${where}
     ORDER BY created_at DESC
     LIMIT $${i} OFFSET $${i + 1}`,
    dataValues
  );

  return { items: rows, totalItems };
}

export async function findPositionsByCampaign(campaignId) {
  const { rows } = await getPool().query(
    `SELECT id, campaign_id, name, department, quota, description, requirements
     FROM positions WHERE campaign_id = $1 ORDER BY id`,
    [campaignId]
  );
  return rows;
}
