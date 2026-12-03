import { getPool } from '../config/database.js';

export async function listNotificationRowsForApplicant(applicantId) {
  const { rows } = await getPool().query(
    `SELECT n.id, n.application_id, n.type,
            n.title, n.message, n.created_at, n.is_read
     FROM notifications AS n
     JOIN applications AS a ON a.id = n.application_id
     WHERE a.applicant_id = $1
     ORDER BY n.created_at DESC, n.id DESC`,
    [applicantId]
  );

  return rows;
}

export async function markNotificationRead(notificationId, validate) {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `SELECT n.id, n.application_id, n.type,
              n.title, n.message, n.created_at, n.is_read,
              a.applicant_id AS owner_id
       FROM notifications AS n
       JOIN applications AS a ON a.id = n.application_id
       WHERE n.id = $1
       FOR UPDATE OF n`,
      [notificationId]
    );

    const notification = rows[0] ?? null;
    validate(notification);

    const { rows: updated } = await client.query(
      `UPDATE notifications
       SET is_read = TRUE
       WHERE id = $1
       RETURNING is_read`,
      [notificationId]
    );

    await client.query('COMMIT');

    return {
      ...notification,
      is_read: updated[0].is_read,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}