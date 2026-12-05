// Campaign, position & slot repository. Parameterized SQL only (S1).
import { getPool } from '../config/database.js';

const CAMPAIGN_COLUMNS = `
  id, name, club_name, description, instructions, status,
  application_start_date, application_end_date,
  TO_CHAR(interview_date, 'YYYY-MM-DD') AS interview_date,
  created_at, updated_at
`;

export async function findCampaignById(id) {
  const { rows } = await getPool().query(
    `SELECT ${CAMPAIGN_COLUMNS} FROM campaigns WHERE id = $1`,
    [id]
  );
  return rows[0] || null;
}

export async function listCampaigns({ status, page, limit, publicOnly = false }) {
  const values = [];
  const conditions = [];
  let i = 1;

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
  const { rows: countRows } = await getPool().query(
    `SELECT COUNT(*)::int FROM campaigns ${where}`,
    values
  );
  const totalItems = countRows[0].count;

  const offset = (page - 1) * limit;
  const { rows } = await getPool().query(
    `SELECT ${CAMPAIGN_COLUMNS}
     FROM campaigns ${where}
     ORDER BY created_at DESC
     LIMIT $${i} OFFSET $${i + 1}`,
    [...values, limit, offset]
  );

  return { items: rows, totalItems };
}

export async function generateNextId(table, prefix) {
  const allowedTables = new Set(['campaigns', 'positions', 'slots']);
  if (!allowedTables.has(table)) throw new Error('Invalid table name');
  const { rows } = await getPool().query(
    `SELECT COALESCE(MAX(CAST(substring(id FROM '(\\d+)$') AS INTEGER)), 0) AS n FROM ${table}`
  );
  const next = Number.parseInt(rows[0].n, 10) + 1;
  return `${prefix}_${String(next).padStart(3, '0')}`;
}

export async function createCampaignWithPositions(campaignData, positionsData) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');

    const { rows: cMax } = await client.query(
      `SELECT COALESCE(MAX(CAST(substring(id FROM '(\\d+)$') AS INTEGER)), 0) AS n FROM campaigns`
    );
    const campaignId = `campaign_${String(Number.parseInt(cMax[0].n, 10) + 1).padStart(3, '0')}`;

    const { rows: cRows } = await client.query(
      `INSERT INTO campaigns (
        id, name, club_name, description, instructions, status,
        application_start_date, application_end_date, interview_date
      ) VALUES ($1, $2, $3, $4, $5, 'DRAFT', $6, $7, $8)
      RETURNING ${CAMPAIGN_COLUMNS}`,
      [
        campaignId,
        campaignData.name,
        campaignData.clubName,
        campaignData.description,
        campaignData.instructions,
        campaignData.applicationStartDate,
        campaignData.applicationEndDate,
        campaignData.interviewDate,
      ]
    );

    const { rows: pMax } = await client.query(
      `SELECT COALESCE(MAX(CAST(substring(id FROM '(\\d+)$') AS INTEGER)), 0) AS n FROM positions`
    );
    let nextPosNum = Number.parseInt(pMax[0].n, 10) + 1;

    const insertedPositions = [];
    for (const p of positionsData) {
      const posId = `position_${String(nextPosNum++).padStart(3, '0')}`;
      const { rows: pRows } = await client.query(
        `INSERT INTO positions (id, campaign_id, name, department, quota, description, requirements)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, campaign_id, name, department, quota, description, requirements`,
        [posId, campaignId, p.name, p.department, p.quota, p.description, p.requirements]
      );
      insertedPositions.push(pRows[0]);
    }

    await client.query('COMMIT');
    return { campaign: cRows[0], positions: insertedPositions };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function updateCampaignById(id, fields) {
  const columnMap = Object.assign(Object.create(null), {
    name: 'name',
    clubName: 'club_name',
    description: 'description',
    instructions: 'instructions',
    applicationStartDate: 'application_start_date',
    applicationEndDate: 'application_end_date',
    interviewDate: 'interview_date',
    status: 'status',
  });

  const sets = [];
  const values = [];
  let i = 1;
  for (const [key, value] of Object.entries(fields)) {
    if (Object.hasOwn(columnMap, key) && value !== undefined) {
      sets.push(`${columnMap[key]} = $${i++}`);
      values.push(value);
    }
  }
  if (!sets.length) return findCampaignById(id);

  sets.push('updated_at = NOW()');
  values.push(id);

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    // Schedule generation locks the campaign first as well. Read the schedule
    // only after acquiring this row lock so a concurrent generation is visible.
    const { rows: current } = await client.query(
      `SELECT status, TO_CHAR(interview_date, 'YYYY-MM-DD') AS interview_date
       FROM campaigns WHERE id = $1 FOR UPDATE`,
      [id]
    );
    if (!current.length) {
      await client.query('COMMIT');
      return null;
    }
    if (['CONFIRMED', 'COMPLETED'].includes(current[0].status)) {
      const error = new Error('Confirmed campaign cannot be modified');
      error.status = 409;
      error.code = 'CAMPAIGN_LOCKED';
      throw error;
    }
    if (
      fields.interviewDate !== undefined &&
      fields.interviewDate !== current[0].interview_date
    ) {
      const { rowCount } = await client.query(
        'SELECT 1 FROM schedules WHERE campaign_id = $1 LIMIT 1',
        [id]
      );
      if (rowCount) {
        const error = new Error('Interview date cannot change while a schedule exists');
        error.status = 409;
        error.code = 'CAMPAIGN_LOCKED';
        throw error;
      }
    }

    const { rows } = await client.query(
      `UPDATE campaigns SET ${sets.join(', ')} WHERE id = $${i} RETURNING ${CAMPAIGN_COLUMNS}`,
      values
    );
    await client.query('COMMIT');
    return rows[0] || null;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function findPositionsByCampaign(campaignId) {
  const { rows } = await getPool().query(
    `SELECT id, campaign_id, name, department, quota, description, requirements
     FROM positions WHERE campaign_id = $1 ORDER BY id`,
    [campaignId]
  );
  return rows;
}

export async function findPositionById(campaignId, positionId) {
  const { rows } = await getPool().query(
    `SELECT id, campaign_id, name, department, quota, description, requirements
     FROM positions WHERE campaign_id = $1 AND id = $2`,
    [campaignId, positionId]
  );
  return rows[0] || null;
}

export async function insertPosition(campaignId, data) {
  const id = await generateNextId('positions', 'position');
  const { rows } = await getPool().query(
    `INSERT INTO positions (id, campaign_id, name, department, quota, description, requirements)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, campaign_id, name, department, quota, description, requirements`,
    [id, campaignId, data.name, data.department, data.quota, data.description, data.requirements]
  );
  return rows[0];
}

export async function updatePositionById(campaignId, positionId, fields) {
  const allowed = ['name', 'department', 'quota', 'description', 'requirements'];
  const sets = [];
  const values = [];
  let i = 1;
  for (const key of allowed) {
    if (fields[key] !== undefined) {
      sets.push(`${key} = $${i++}`);
      values.push(fields[key]);
    }
  }
  if (!sets.length) return findPositionById(campaignId, positionId);

  values.push(campaignId, positionId);
  const { rows } = await getPool().query(
    `UPDATE positions SET ${sets.join(', ')}
     WHERE campaign_id = $${i} AND id = $${i + 1}
     RETURNING id, campaign_id, name, department, quota, description, requirements`,
    values
  );
  return rows[0] || null;
}

export async function countApplicationsByPosition(positionId) {
  const { rows } = await getPool().query(
    'SELECT COUNT(*)::int AS count FROM applications WHERE position_id = $1',
    [positionId]
  );
  return rows[0].count;
}

export async function deletePositionById(campaignId, positionId) {
  const { rowCount } = await getPool().query(
    'DELETE FROM positions WHERE campaign_id = $1 AND id = $2',
    [campaignId, positionId]
  );
  return rowCount > 0;
}

export async function findSlotsByCampaign(campaignId) {
  const { rows } = await getPool().query(
    `SELECT id, campaign_id, start_time, end_time
     FROM slots WHERE campaign_id = $1 ORDER BY start_time ASC`,
    [campaignId]
  );
  return rows;
}

export async function findSlotById(campaignId, slotId) {
  const { rows } = await getPool().query(
    `SELECT id, campaign_id, start_time, end_time
     FROM slots WHERE campaign_id = $1 AND id = $2`,
    [campaignId, slotId]
  );
  return rows[0] || null;
}

export async function insertSlots(campaignId, slotsData) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const { rows: maxRow } = await client.query(
      `SELECT COALESCE(MAX(CAST(substring(id FROM '(\\d+)$') AS INTEGER)), 0) AS n FROM slots`
    );
    let nextNum = Number.parseInt(maxRow[0].n, 10) + 1;

    const inserted = [];
    for (const s of slotsData) {
      const id = `slot_${String(nextNum++).padStart(3, '0')}`;
      const { rows } = await client.query(
        `INSERT INTO slots (id, campaign_id, start_time, end_time)
         VALUES ($1, $2, $3, $4)
         RETURNING id, campaign_id, start_time, end_time`,
        [id, campaignId, s.startTime, s.endTime]
      );
      inserted.push(rows[0]);
    }
    await client.query('COMMIT');
    return inserted;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function isSlotUsedInApplications(campaignId, slotId) {
  const { rows } = await getPool().query(
    `SELECT 1 FROM applications
     WHERE campaign_id = $1 AND availability_slot_ids ? $2
     LIMIT 1`,
    [campaignId, slotId]
  );
  return rows.length > 0;
}

export async function deleteSlotById(campaignId, slotId) {
  const { rowCount } = await getPool().query(
    'DELETE FROM slots WHERE campaign_id = $1 AND id = $2',
    [campaignId, slotId]
  );
  return rowCount > 0;
}
