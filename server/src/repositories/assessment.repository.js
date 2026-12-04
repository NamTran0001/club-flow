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

    const { rows: identity } = await client.query(
      `SELECT i.application_id, a.campaign_id
       FROM interviews AS i
       JOIN applications AS a ON a.id = i.application_id
       WHERE i.id = $1`,
      [interviewId]
    );
    if (!identity.length) {
      validate({ interview: null, campaignStatus: null, resultPublished: false });
    }

    // Campaign completion locks campaigns; result recording and publication
    // lock applications, then interviews, then results. Keep that order here.
    const { rows: campaigns } = await client.query(
      'SELECT status FROM campaigns WHERE id = $1 FOR UPDATE',
      [identity[0].campaign_id]
    );
    await client.query(
      'SELECT id FROM applications WHERE id = $1 FOR UPDATE',
      [identity[0].application_id]
    );

    const { rows: interviews } = await client.query(
      `SELECT id, application_id, interviewer_id, status
       FROM interviews
       WHERE id = $1
       FOR UPDATE`,
      [interviewId]
    );

    const { rows: results } = await client.query(
      'SELECT published FROM results WHERE application_id = $1 FOR UPDATE',
      [identity[0].application_id]
    );

    validate({
      interview: interviews[0] ?? null,
      campaignStatus: campaigns[0]?.status ?? null,
      resultPublished: results[0]?.published === true,
    });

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
