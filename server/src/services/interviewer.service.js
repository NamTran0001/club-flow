import {
  replacePositionAssignments,
  replaceAvailability,
  listMyAssignmentDetails,
  listAvailabilityRows,
  findActiveCampaignId,
  listConfirmedInterviewRows,
} from '../repositories/interviewer.repository.js';
import { findUserById } from '../repositories/user.repository.js';
import {
  findCampaignById,
  findPositionsByCampaign,
} from '../repositories/campaign.repository.js';

import {
  listInterviewerRows,
  listPositionAssignmentRows,
} from '../repositories/interviewer.repository.js';

export async function getInterviewers({ campaignId, positionId, page, limit }) {
  const [users, assignments] = await Promise.all([
    listInterviewerRows(),
    listPositionAssignmentRows(campaignId),
  ]);

  // When a position is requested, only interviewers assigned to it are
  // returned (contract: campaignId + positionId filter).
  const visibleUsers = positionId
    ? users.filter((user) =>
        assignments.some(
          (assignment) =>
            assignment.interviewer_id === user.id &&
            assignment.position_id === positionId
        )
      )
    : users;

  const items = visibleUsers.map((user) => {
    const byCampaign = new Map();

    for (const assignment of assignments) {
      if (assignment.interviewer_id !== user.id) continue;

      if (!byCampaign.has(assignment.campaign_id)) {
        byCampaign.set(assignment.campaign_id, []);
      }
      byCampaign.get(assignment.campaign_id).push(assignment.position_id);
    }

    return {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role,
      assignments: [...byCampaign].map(([id, positionIds]) => ({
        campaignId: id,
        positionIds,
      })),
    };
  });

  const totalItems = items.length;

  return {
    items: items.slice((page - 1) * limit, page * limit),
    pagination: {
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit),
    },
  };
}

function fail(status, code, message, details) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  if (details) error.details = details;
  throw error;
}

async function getEditableInterviewerCampaign(interviewerId, campaignId) {
  const interviewer = await findUserById(interviewerId);

  if (!interviewer || interviewer.role !== 'INTERVIEWER') {
    fail(404, 'INTERVIEWER_NOT_FOUND', 'Interviewer not found');
  }

  if (typeof campaignId !== 'string' || !campaignId.trim()) {
    fail(400, 'VALIDATION_ERROR', 'campaignId is required', {
      campaignId: 'Required',
    });
  }

  const campaign = await findCampaignById(campaignId);

  if (!campaign) {
    fail(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
  }

  if (['CONFIRMED', 'COMPLETED'].includes(campaign.status)) {
    fail(409, 'CAMPAIGN_LOCKED', 'Campaign is locked');
  }

  return campaign;
}

export async function setPositions(interviewerId, body) {
  const campaign = await getEditableInterviewerCampaign(
    interviewerId,
    body?.campaignId
  );

  const positionIds = body?.positionIds;

  if (
    !Array.isArray(positionIds) ||
    positionIds.length === 0 ||
    positionIds.some((id) => typeof id !== 'string') ||
    new Set(positionIds).size !== positionIds.length
  ) {
    fail(400, 'VALIDATION_ERROR', 'Invalid positionIds', {
      positionIds: 'Provide at least one unique position id',
    });
  }

  const positions = await findPositionsByCampaign(campaign.id);
  const validIds = new Set(positions.map((position) => position.id));

  if (positionIds.some((id) => !validIds.has(id))) {
    fail(400, 'VALIDATION_ERROR', 'Invalid positionIds', {
      positionIds: 'Every position must belong to the campaign',
    });
  }

  const savedIds = await replacePositionAssignments(
    interviewerId,
    campaign.id,
    positionIds
  );

  return {
    interviewerId,
    campaignId: campaign.id,
    positionIds: savedIds,
  };
}

function vietnamDate(isoTime) {
  const milliseconds = Date.parse(isoTime);
  return new Date(milliseconds + 7 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}

export async function setAvailability(interviewerId, body) {
  const campaign = await getEditableInterviewerCampaign(
    interviewerId,
    body?.campaignId
  );

  if (!Array.isArray(body?.slots)) {
    fail(400, 'VALIDATION_ERROR', 'Invalid slots', {
      slots: 'Must be an array',
    });
  }

  const slots = body.slots;

  for (const slot of slots) {
    const start = slot?.startTime;
    const end = slot?.endTime;
    const hasOffset = (value) =>
      typeof value === 'string' && /(Z|[+-]\d{2}:\d{2})$/.test(value);

    if (
      !hasOffset(start) ||
      !hasOffset(end) ||
      !Number.isFinite(Date.parse(start)) ||
      !Number.isFinite(Date.parse(end)) ||
      Date.parse(start) >= Date.parse(end) ||
      vietnamDate(start) !== campaign.interview_date ||
      vietnamDate(end) !== campaign.interview_date
    ) {
      fail(400, 'VALIDATION_ERROR', 'Invalid availability interval', {
        slots: 'Use valid non-empty intervals on the campaign interview date',
      });
    }
  }

  const sorted = [...slots].sort(
    (a, b) => Date.parse(a.startTime) - Date.parse(b.startTime)
  );

  for (let i = 1; i < sorted.length; i += 1) {
    if (Date.parse(sorted[i].startTime) < Date.parse(sorted[i - 1].endTime)) {
      fail(400, 'VALIDATION_ERROR', 'Overlapping availability intervals', {
        slots: 'Intervals must not overlap',
      });
    }
  }

  const savedSlots = await replaceAvailability(
    interviewerId,
    campaign.id,
    sorted
  );

  return {
    interviewerId,
    campaignId: campaign.id,
    slots: savedSlots,
  };
}

export async function getInterviewerProfile(interviewerId) {
  const user = await findUserById(interviewerId);

  if (!user || user.role !== 'INTERVIEWER') {
    fail(404, 'INTERVIEWER_NOT_FOUND', 'Interviewer not found');
  }

  const rows = await listPositionAssignmentRows(null);
  const byCampaign = new Map();

  for (const row of rows) {
    if (row.interviewer_id !== interviewerId) continue;

    if (!byCampaign.has(row.campaign_id)) {
      byCampaign.set(row.campaign_id, []);
    }

    byCampaign.get(row.campaign_id).push(row.position_id);
  }

  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    role: user.role,
    assignments: [...byCampaign].map(([campaignId, positionIds]) => ({
      campaignId,
      positionIds,
    })),
  };
}

export async function getMyAssignments(interviewerId) {
  const rows = await listMyAssignmentDetails(interviewerId);
  const byCampaign = new Map();

  for (const row of rows) {
    if (!byCampaign.has(row.campaign_id)) {
      byCampaign.set(row.campaign_id, {
        campaignId: row.campaign_id,
        campaignName: row.campaign_name,
        positions: [],
      });
    }

    byCampaign.get(row.campaign_id).positions.push({
      id: row.position_id,
      name: row.position_name,
      department: row.department,
    });
  }

  return [...byCampaign.values()];
}

export async function getInterviewerAvailability(interviewerId, campaignId) {
  const user = await findUserById(interviewerId);

  if (!user || user.role !== 'INTERVIEWER') {
    fail(404, 'INTERVIEWER_NOT_FOUND', 'Interviewer not found');
  }

  const selectedCampaignId = campaignId ?? await findActiveCampaignId();
  if (!selectedCampaignId) return [];

  const rows = await listAvailabilityRows(interviewerId, selectedCampaignId);

  return rows.map((row) => ({
    id: row.id,
    interviewerId: row.interviewer_id,
    campaignId: row.campaign_id,
    startTime: row.start_time.toISOString(),
    endTime: row.end_time.toISOString(),
    isAvailable: row.is_available,
  }));
}

export async function getMyInterviews(interviewerId, page, limit) {
  const { rows, totalItems } = await listConfirmedInterviewRows(
    interviewerId,
    page,
    limit
  );

  return {
    items: rows.map((row) => ({
      id: row.id,
      applicationId: row.application_id,
      campaignId: row.campaign_id,
      applicant: {
        fullName: row.applicant_name,
        studentId: row.student_id,
      },
      positionId: row.position_id,
      positionName: row.position_name,
      startTime: row.start_time.toISOString(),
      endTime: row.end_time.toISOString(),
      room: {
        id: row.room_id,
        name: row.room_name,
      },
      status: row.status,
    })),
    pagination: {
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit),
    },
  };
}