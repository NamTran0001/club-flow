// Application repository. Parameterized SQL only.
import { getPool } from '../config/database.js';

export async function findApplicationById(id) {
  const { rows } = await getPool().query(
    `SELECT a.id, a.campaign_id, a.position_id, a.applicant_id, a.student_id, a.full_name,
            a.email, a.phone, a.cv_file_name, a.cv_size_bytes, a.cv_storage_name,
            a.motivation_statement, a.availability_slot_ids, a.status, a.submitted_at,
            a.internal_notes, a.reviewed_at,
            c.name AS campaign_name,
            p.name AS position_name
     FROM applications a
     JOIN campaigns c ON c.id = a.campaign_id
     JOIN positions p ON p.id = a.position_id
     WHERE a.id = $1`,
    [id]
  );
  return rows[0] || null;
}

export async function findApplicationByApplicantPosition(campaignId, positionId, applicantId) {
  const { rows } = await getPool().query(
    `SELECT id FROM applications
     WHERE campaign_id = $1 AND position_id = $2 AND applicant_id = $3`,
    [campaignId, positionId, applicantId]
  );
  return rows[0] || null;
}

export async function listMyApplications({ applicantId, status, page, limit }) {
  const values = [applicantId];
  let conditions = ['a.applicant_id = $1'];
  let i = 2;

  if (status) {
    if (!['PENDING', 'SHORTLISTED', 'REJECTED'].includes(status)) {
      const error = new Error('Invalid status filter');
      error.status = 400;
      error.code = 'VALIDATION_ERROR';
      error.details = { status: 'Must be PENDING, SHORTLISTED or REJECTED' };
      throw error;
    }
    conditions.push(`a.status = $${i}`);
    values.push(status);
    i += 1;
  }

  const where = `WHERE ${conditions.join(' AND ')}`;
  const countQuery = `SELECT COUNT(*)::int FROM applications a ${where}`;
  const { rows: countRows } = await getPool().query(countQuery, values);
  const totalItems = countRows[0].count;

  const offset = (page - 1) * limit;
  const dataValues = [...values, limit, offset];
  const { rows } = await getPool().query(
    `SELECT a.id, a.campaign_id, a.position_id, a.applicant_id, a.student_id, a.full_name,
            a.email, a.phone, a.cv_file_name, a.cv_size_bytes, a.cv_storage_name,
            a.motivation_statement, a.availability_slot_ids, a.status, a.submitted_at,
            a.internal_notes, a.reviewed_at,
            c.name AS campaign_name,
            p.name AS position_name
     FROM applications a
     JOIN campaigns c ON c.id = a.campaign_id
     JOIN positions p ON p.id = a.position_id
     ${where}
     ORDER BY a.submitted_at DESC
     LIMIT $${i} OFFSET $${i + 1}`,
    dataValues
  );

  return { items: rows, totalItems };
}

export async function insertApplication(application) {
  const {
    id, campaignId, positionId, applicantId, studentId, fullName, email, phone,
    cvFileName, cvSizeBytes, cvStorageName, motivationStatement,
    availabilitySlotIds, status, submittedAt,
  } = application;
  const { rows } = await getPool().query(
    `INSERT INTO applications (
      id, campaign_id, position_id, applicant_id, student_id, full_name, email,
      phone, cv_file_name, cv_size_bytes, cv_storage_name, motivation_statement,
      availability_slot_ids, status, submitted_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
    RETURNING id, campaign_id, position_id, applicant_id, status, submitted_at`,
    [
      id, campaignId, positionId, applicantId, studentId, fullName, email, phone,
      cvFileName, cvSizeBytes, cvStorageName, motivationStatement,
      JSON.stringify(availabilitySlotIds), status, submittedAt,
    ]
  );
  return rows[0];
}

export async function updateScreening(id, status, internalNotes) {
  const { rows } = await getPool().query(
    `UPDATE applications
     SET status = $1, internal_notes = $2, reviewed_at = NOW(), updated_at = NOW()
     WHERE id = $3
     RETURNING id, status, internal_notes, reviewed_at`,
    [status, internalNotes, id]
  );
  return rows[0] || null;
}

export async function listApplicationsForReview({ campaignId, positionId, status, search, sortBy, order, page, limit }) {
  const values = [];
  const conditions = [];
  let i = 1;

  if (campaignId) {
    conditions.push(`a.campaign_id = $${i++}`);
    values.push(campaignId);
  }
  if (positionId) {
    conditions.push(`a.position_id = $${i++}`);
    values.push(positionId);
  }
  if (status) {
    if (!['PENDING', 'SHORTLISTED', 'REJECTED'].includes(status)) {
      const error = new Error('Invalid status filter');
      error.status = 400;
      error.code = 'VALIDATION_ERROR';
      error.details = { status: 'Must be PENDING, SHORTLISTED or REJECTED' };
      throw error;
    }
    conditions.push(`a.status = $${i++}`);
    values.push(status);
  }
  if (search && String(search).trim()) {
    conditions.push(`(a.full_name ILIKE $${i} OR a.email ILIKE $${i} OR a.student_id ILIKE $${i})`);
    values.push(`%${String(search).trim()}%`);
    i += 1;
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  // Allowlist sort columns (S1: sort/filter field names checked against a list).
  // A null-prototype object means keys such as "__proto__" or "constructor"
  // cannot resolve to Object.prototype members.
  const allowedSort = Object.assign(Object.create(null), {
    submittedAt: 'a.submitted_at',
    fullName: 'a.full_name',
    status: 'a.status',
  });
  const dbSort = Object.hasOwn(allowedSort, sortBy)
    ? allowedSort[sortBy]
    : 'a.submitted_at';
  const sortOrder = order === 'asc' ? 'ASC' : 'DESC';

  const countQuery = `SELECT COUNT(*)::int FROM applications a ${where}`;
  const { rows: countRows } = await getPool().query(countQuery, values);
  const totalItems = countRows[0].count;

  const offset = (page - 1) * limit;
  const dataValues = [...values, limit, offset];
  const { rows } = await getPool().query(
    `SELECT a.id, a.campaign_id, a.position_id, a.applicant_id, a.student_id, a.full_name,
           a.email, a.phone, a.cv_file_name, a.cv_size_bytes, a.cv_storage_name,
           a.motivation_statement, a.availability_slot_ids, a.status, a.submitted_at,
           a.internal_notes, a.reviewed_at,
           p.name AS position_name,
           c.name AS campaign_name
    FROM applications a
    JOIN positions p ON p.id = a.position_id
    JOIN campaigns c ON c.id = a.campaign_id
     ${where}
     ORDER BY ${dbSort} ${sortOrder}
     LIMIT $${i} OFFSET $${i + 1}`,
    dataValues
  );

  return { items: rows, totalItems };
}

export async function getApplicationStatisticsByCampaign(campaignId) {
  const { rows } = await getPool().query(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE status = 'PENDING')::int AS pending,
       COUNT(*) FILTER (WHERE status = 'SHORTLISTED')::int AS shortlisted,
       COUNT(*) FILTER (WHERE status = 'REJECTED')::int AS rejected
     FROM applications
     WHERE campaign_id = $1`,
    [campaignId]
  );
  return rows[0];
}

export async function listApplicationsForExport({ campaignId, status }) {
  const values = [campaignId];
  const conditions = ['a.campaign_id = $1'];
  let i = 2;

  if (status) {
    if (!['PENDING', 'SHORTLISTED', 'REJECTED'].includes(status)) {
      const error = new Error('Invalid status filter');
      error.status = 400;
      error.code = 'VALIDATION_ERROR';
      error.details = { status: 'Must be PENDING, SHORTLISTED or REJECTED' };
      throw error;
    }
    conditions.push(`a.status = $${i++}`);
    values.push(status);
  }

  const { rows } = await getPool().query(
    `SELECT a.id, a.student_id, a.full_name, a.email, a.status, a.submitted_at,
            p.name AS position_name
     FROM applications a
     JOIN positions p ON p.id = a.position_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY a.submitted_at ASC`,
    values
  );
  return rows;
}
