import {
  findInterviewAssessment,
  upsertInterviewAssessment,
} from '../repositories/assessment.repository.js';

function fail(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  throw error;
}

function toAssessment(row) {
  return {
    id: row.assessment_id ?? row.id,
    interviewId: row.interview_id,
    applicationId: row.application_id,
    interviewerId: row.interviewer_id,
    score: row.score,
    recommendation: row.recommendation,
    comments: row.comments,
    submittedAt: row.submitted_at.toISOString(),
  };
}

export async function getAssessment(interviewId, user) {
  const row = await findInterviewAssessment(interviewId);

  if (!row) {
    fail(404, 'INTERVIEW_NOT_FOUND', 'Interview not found');
  }

  const allowed =
    user.role === 'EXECUTIVE' ||
    (
      user.role === 'INTERVIEWER' &&
      user.id === row.interviewer_id
    );

  if (!allowed) {
    fail(403, 'FORBIDDEN', 'You cannot read this assessment');
  }

  if (!row.assessment_id) {
    fail(
      404,
      'ASSESSMENT_NOT_FOUND',
      'No assessment exists for this interview'
    );
  }

  return toAssessment(row);
}

export async function saveAssessment(interviewId, user, body) {
  const score = body?.score;
  const recommendation = body?.recommendation;
  const comments = body?.comments === undefined ? '' : body.comments;
  if (
    !Number.isInteger(score) ||
    score < 1 ||
    score > 5 ||
    !['PASS', 'FAIL'].includes(recommendation) ||
    typeof comments !== 'string' ||
    [...comments].length > 1000
  ) {
    fail(400, 'VALIDATION_ERROR', 'Invalid assessment fields');
  }

  const result = await upsertInterviewAssessment(
    interviewId,
    { score, recommendation, comments },
    ({ interview, campaignStatus, resultPublished }) => {
      if (!interview) {
        fail(404, 'INTERVIEW_NOT_FOUND', 'Interview not found');
      }

      if (
        user.role !== 'INTERVIEWER' ||
        user.id !== interview.interviewer_id
      ) {
        fail(
          403,
          'FORBIDDEN',
          'Only the assigned Interviewer can submit an assessment'
        );
      }

      if (interview.status !== 'COMPLETED') {
        fail(
          409,
          'INTERVIEW_NOT_COMPLETED',
          'The interview has not been completed'
        );
      }

      if (resultPublished || campaignStatus === 'COMPLETED') {
        fail(
          409,
          'ASSESSMENT_LOCKED',
          'Assessment cannot change after publication or campaign completion'
        );
      }
    }
  );

  return {
    data: toAssessment({
      ...result.row,
      assessment_id: result.row.id,
    }),
    replaced: result.replaced,
  };
}
