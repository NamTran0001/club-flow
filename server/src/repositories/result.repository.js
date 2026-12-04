import { getPool } from '../config/database.js';
import { randomUUID } from 'node:crypto';

export async function findApplicationResult(applicationId) {
  const { rows } = await getPool().query(
    `SELECT a.id AS application_id,
            a.applicant_id,
            a.status AS application_status,
            r.status AS result_status,
            r.published,
            r.decided_at,
            r.published_at
     FROM applications AS a
     LEFT JOIN results AS r ON r.application_id = a.id
     WHERE a.id = $1`,
    [applicationId]
  );

  return rows[0] ?? null;
}

export async function recordApplicationResult(
  applicationId,
  status,
  validate
) {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');

    const { rows: applications } = await client.query(
      `SELECT id, applicant_id, status
       FROM applications
       WHERE id = $1
       FOR UPDATE`,
      [applicationId]
    );

    const { rows: interviews } = await client.query(
      `SELECT i.id, i.status,
              ass.id AS assessment_id
       FROM interviews AS i
       LEFT JOIN assessments AS ass ON ass.interview_id = i.id
       WHERE i.application_id = $1
       FOR UPDATE OF i`,
      [applicationId]
    );

    const { rows: existingResults } = await client.query(
      `SELECT application_id, published
       FROM results
       WHERE application_id = $1
       FOR UPDATE`,
      [applicationId]
    );

    // Service kiểm tra SHORTLISTED, COMPLETED, assessment và khóa publish.
    validate({
      application: applications[0] ?? null,
      interview: interviews[0] ?? null,
      existingResult: existingResults[0] ?? null,
    });

    const { rows } = await client.query(
      `INSERT INTO results
       (application_id, status, published, decided_at, published_at)
       VALUES ($1, $2, FALSE, NOW(), NULL)
       ON CONFLICT (application_id) DO UPDATE
       SET status = EXCLUDED.status,
           decided_at = NOW()
       WHERE results.published = FALSE
       RETURNING application_id, status, published,
                 decided_at, published_at`,
      [applicationId, status]
    );

    await client.query('COMMIT');
    return rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function publishApplicationResult(
  applicationId,
  validateAndBuildNotification
) {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');

    const { rows: applications } = await client.query(
      `SELECT id, applicant_id, status
       FROM applications
       WHERE id = $1
       FOR UPDATE`,
      [applicationId]
    );

    const { rows: interviews } = await client.query(
      `SELECT i.id, i.status,
              ass.id AS assessment_id
       FROM interviews AS i
       LEFT JOIN assessments AS ass ON ass.interview_id = i.id
       WHERE i.application_id = $1
       FOR UPDATE OF i`,
      [applicationId]
    );

    const { rows: results } = await client.query(
      `SELECT application_id, status, published,
              decided_at, published_at
       FROM results
       WHERE application_id = $1
       FOR UPDATE`,
      [applicationId]
    );

    // Service kiểm tra điều kiện và tạo nội dung thông báo.
    const notification = validateAndBuildNotification({
      application: applications[0] ?? null,
      interview: interviews[0] ?? null,
      result: results[0] ?? null,
    });

    const alreadyPublished = results[0].published;
    let savedResult = results[0];

    if (!alreadyPublished) {
      const { rows: updated } = await client.query(
        `UPDATE results
         SET published = TRUE,
             published_at = NOW()
         WHERE application_id = $1
         RETURNING application_id, status, published,
                   decided_at, published_at`,
        [applicationId]
      );
      savedResult = updated[0];
    }

    // UNIQUE(application_id) giữ đúng một thông báo khi gọi lại.
    await client.query(
      `INSERT INTO notifications
       (id, application_id, applicant_id, type, title, message)
       VALUES ($1, $2, $3, 'RESULT_PUBLISHED', $4, $5)
       ON CONFLICT (application_id) DO NOTHING`,
      [
        `notification_${randomUUID()}`,
        applicationId,
        applications[0].applicant_id,
        notification.title,
        notification.message,
      ]
    );

    await client.query('COMMIT');

    return { row: savedResult, alreadyPublished };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}