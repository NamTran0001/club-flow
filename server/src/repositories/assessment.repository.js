import { randomUUID } from 'node:crypto';
import { getPool } from '../config/database.js';

export async function findInterviewAssessment(interviewId) {
  const { rows } = await getPool().query(
    `SELECT i.id AS interview_id,
            i.application_id,
            i.interviewer_id,
            i.status AS interview_status,
            a.id AS assessment_id,
            a.score,
            a.recommendation,
            a.comments,
            a.submitted_at
     FROM interviews AS i
     LEFT JOIN assessments AS a ON a.interview_id = i.id
     WHERE i.id = $1`,
    [interviewId]
  );

  return rows[0] ?? null;
}

export async function upsertInterviewAssessment(
  interviewId,
  values,
  validate
) {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');

    const { rows: interviews } = await client.query(
      `SELECT id, application_id, interviewer_id, status
       FROM interviews
       WHERE id = $1
       FOR UPDATE`,
      [interviewId]
    );

    // Kiểm tra quyền và trạng thái COMPLETED trước khi ghi.
    validate(interviews[0] ?? null);

    const { rows: existing } = await client.query(
      'SELECT id FROM assessments WHERE interview_id = $1',
      [interviewId]
    );

    const { rows } = await client.query(
      `INSERT INTO assessments
       (id, interview_id, score, recommendation, comments)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (interview_id) DO UPDATE
       SET score = EXCLUDED.score,
           recommendation = EXCLUDED.recommendation,
           comments = EXCLUDED.comments,
           submitted_at = NOW()
       RETURNING id, interview_id, score,
                 recommendation, comments, submitted_at`,
      [
        `assessment_${randomUUID()}`,
        interviewId,
        values.score,
        values.recommendation,
        values.comments,
      ]
    );

    await client.query('COMMIT');

    return {
      row: {
        ...rows[0],
        application_id: interviews[0].application_id,
        interviewer_id: interviews[0].interviewer_id,
      },
      replaced: existing.length > 0,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}