import {
  findApplicationResult,
  recordApplicationResult,
  publishApplicationResult,
} from '../repositories/result.repository.js';

function fail(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  throw error;
}

function pendingResult(applicationId) {
  return {
    applicationId,
    status: 'PENDING',
    published: false,
    decidedAt: null,
    publishedAt: null,
  };
}

function visibleResult(row) {
  return {
    applicationId: row.application_id,
    status: row.result_status ?? row.status,
    published: row.published,
    decidedAt: row.decided_at?.toISOString() ?? null,
    publishedAt: row.published_at?.toISOString() ?? null,
  };
}

export async function getFinalResult(applicationId, user) {
  const row = await findApplicationResult(applicationId);

  if (!row) {
    fail(404, 'APPLICATION_NOT_FOUND', 'Application not found');
  }

  const isExecutive = user.role === 'EXECUTIVE';
  const isApplicantOwner =
    user.role === 'APPLICANT' &&
    user.id === row.applicant_id;

  if (!isExecutive && !isApplicantOwner) {
    fail(403, 'FORBIDDEN', 'You cannot read this result');
  }

  if (!row.result_status) {
    return pendingResult(applicationId);
  }

  if (isApplicantOwner && !row.published) {
    return pendingResult(applicationId);
  }

  return visibleResult(row);
}

export async function setFinalResult(applicationId, body) {
  const status = body?.status;

  if (!['PASS', 'FAIL'].includes(status)) {
    fail(400, 'VALIDATION_ERROR', 'status must be PASS or FAIL');
  }

  const saved = await recordApplicationResult(
    applicationId,
    status,
    ({ application, interview, existingResult }) => {
      if (!application) {
        fail(404, 'APPLICATION_NOT_FOUND', 'Application not found');
      }

      if (application.status !== 'SHORTLISTED') {
        fail(
          409,
          'APPLICATION_NOT_ELIGIBLE',
          'Application is not shortlisted'
        );
      }

      if (!interview || interview.status !== 'COMPLETED') {
        fail(
          409,
          'INTERVIEW_NOT_COMPLETED',
          'Interview has not been completed'
        );
      }

      if (!interview.assessment_id) {
        fail(
          409,
          'ASSESSMENT_NOT_SUBMITTED',
          'Interview assessment has not been submitted'
        );
      }

      if (existingResult?.published) {
        fail(409, 'RESULT_LOCKED', 'Published result cannot be changed');
      }
    }
  );

  return visibleResult(saved);
}

export async function publishFinalResult(applicationId) {
  const { row, alreadyPublished } = await publishApplicationResult(
    applicationId,
    ({ application, interview, result }) => {
      if (!application) {
        fail(404, 'APPLICATION_NOT_FOUND', 'Application not found');
      }

      if (application.status !== 'SHORTLISTED') {
        fail(
          409,
          'APPLICATION_NOT_ELIGIBLE',
          'Application is not shortlisted'
        );
      }

      if (!result) {
        fail(409, 'RESULT_NOT_RECORDED', 'Final result not recorded');
      }

      // Gọi lại một kết quả đã publish vẫn trả 200.
      if (!result.published) {
        if (!interview || interview.status !== 'COMPLETED') {
          fail(
            409,
            'INTERVIEW_NOT_COMPLETED',
            'Interview has not been completed'
          );
        }

        if (!interview.assessment_id) {
          fail(
            409,
            'ASSESSMENT_NOT_SUBMITTED',
            'Interview assessment has not been submitted'
          );
        }
      }

      const match = /^application_(\d+)$/.exec(applicationId);
      const code = match
        ? `A${String(Number(match[1])).padStart(2, '0')}`
        : applicationId;

      return {
        title: 'Kết quả tuyển thành viên',
        message: `Đơn ${code} của bạn đã có kết quả: ${result.status}.`,
      };
    }
  );

  return {
    data: visibleResult(row),
    alreadyPublished,
  };
}