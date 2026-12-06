// Campaign service (C1 public campaigns + C3/C4 executive management, R1, R7).
import {
  findCampaignById,
  listCampaigns,
  createCampaignWithPositions,
  updateCampaignById,
  findPositionsByCampaign,
  findPositionById,
  insertPosition,
  updatePositionById,
  countApplicationsByPosition,
  deletePositionById,
  findSlotsByCampaign,
  findSlotById,
  insertSlots,
  isSlotUsedInApplications,
  deleteSlotById,
} from '../repositories/campaign.repository.js';

const PUBLIC_STATUSES = ['OPEN', 'CONFIRMED'];
const VALID_STATUSES = ['DRAFT', 'OPEN', 'CLOSED', 'CONFIRMED', 'COMPLETED'];
const LOCKED_STATUSES = ['CONFIRMED', 'COMPLETED'];
const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

function makeError(status, code, message, details) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  if (details) err.details = details;
  return err;
}

function isPubliclyVisible(status, viewerRole) {
  if (viewerRole === 'EXECUTIVE') return true;
  return PUBLIC_STATUSES.includes(status);
}

function parseIsoTimestamp(val) {
  if (typeof val !== 'string' || !val.trim()) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDateOnly(val) {
  if (!val) return null;
  if (typeof val === 'string') return val.slice(0, 10);
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return null;
}

function mapPositionRow(p) {
  return {
    id: p.id,
    campaignId: p.campaign_id,
    department: p.department,
    name: p.name,
    quota: p.quota,
    description: p.description,
    requirements: p.requirements,
  };
}

function mapSlotRow(s) {
  return {
    id: s.id,
    campaignId: s.campaign_id,
    startTime: s.start_time instanceof Date ? s.start_time.toISOString() : s.start_time,
    endTime: s.end_time instanceof Date ? s.end_time.toISOString() : s.end_time,
  };
}

export function mapCampaignRow(row, positions) {
  return {
    id: row.id,
    name: row.name,
    clubName: row.club_name,
    description: row.description,
    applicationStartDate: row.application_start_date instanceof Date
      ? row.application_start_date.toISOString()
      : row.application_start_date,
    applicationEndDate: row.application_end_date instanceof Date
      ? row.application_end_date.toISOString()
      : row.application_end_date,
    interviewDate: formatDateOnly(row.interview_date),
    instructions: row.instructions,
    status: row.status,
    positions: (positions || []).map(mapPositionRow),
  };
}

function validateDateOrder(startStr, endStr, interviewDateStr, details) {
  const start = parseIsoTimestamp(startStr);
  const end = parseIsoTimestamp(endStr);

  if (!start) details.applicationStartDate = 'Must be a valid ISO 8601 timestamp';
  if (!end) details.applicationEndDate = 'Must be a valid ISO 8601 timestamp';
  if (start && end && end.getTime() <= start.getTime()) {
    details.applicationEndDate = 'Must be after applicationStartDate';
  }

  if (typeof interviewDateStr !== 'string' || !DATE_ONLY_RE.test(interviewDateStr)) {
    details.interviewDate = 'Must be in YYYY-MM-DD format';
  } else if (end) {
    const interviewEndOfDay = new Date(`${interviewDateStr}T23:59:59+07:00`);
    if (Number.isNaN(interviewEndOfDay.getTime())) {
      details.interviewDate = 'Invalid interviewDate';
    } else if (interviewEndOfDay.getTime() <= end.getTime()) {
      details.interviewDate = 'Must be after applicationEndDate';
    }
  }
}

export async function getPublicCampaigns({ viewerRole, status, page, limit }) {
  if (status && !VALID_STATUSES.includes(status)) {
    throw makeError(400, 'VALIDATION_ERROR', 'Invalid status filter', {
      status: 'Must be DRAFT, OPEN, CLOSED, CONFIRMED or COMPLETED',
    });
  }

  const publicOnly = viewerRole !== 'EXECUTIVE';
  if (publicOnly && status && !PUBLIC_STATUSES.includes(status)) {
    return { items: [], pagination: { page, limit, totalItems: 0, totalPages: 0 } };
  }

  const { items, totalItems } = await listCampaigns({ status, page, limit, publicOnly });
  const itemsWithPositions = await Promise.all(
    items.map(async (c) => {
      const positions = await findPositionsByCampaign(c.id);
      return mapCampaignRow(c, positions);
    })
  );

  return {
    items: itemsWithPositions,
    pagination: {
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit) || 0,
    },
  };
}

export async function getCampaignDetail(id, viewerRole) {
  const campaign = await findCampaignById(id);
  if (!campaign) return null;

  if (!isPubliclyVisible(campaign.status, viewerRole)) {
    throw makeError(403, 'FORBIDDEN', 'You cannot access this campaign');
  }

  const positions = await findPositionsByCampaign(id);
  return mapCampaignRow(campaign, positions);
}

// --- Executive: Create draft campaign ---
export async function createCampaign(body) {
  const details = {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const clubName = typeof body.clubName === 'string' ? body.clubName.trim() : '';
  const description = body.description === undefined ? '' : body.description;
  const instructions = body.instructions === undefined ? '' : body.instructions;

  if (!name || name.length > 150) {
    details.name = 'Campaign name is required (1-150 characters)';
  }
  if (!clubName || clubName.length > 120) {
    details.clubName = 'Club name is required (1-120 characters)';
  }
  if (typeof description !== 'string' || description.length > 1000) {
    details.description = 'Description must be a string up to 1000 characters';
  }
  if (typeof instructions !== 'string' || instructions.length > 1000) {
    details.instructions = 'Instructions must be a string up to 1000 characters';
  }

  validateDateOrder(body.applicationStartDate, body.applicationEndDate, body.interviewDate, details);

  const normalizedPositions = [];
  if (!Array.isArray(body.positions) || body.positions.length === 0) {
    details.positions = 'At least one position is required';
  } else {
    body.positions.forEach((p, idx) => {
      const pName = typeof p?.name === 'string' ? p.name.trim() : '';
      const pDept = typeof p?.department === 'string' ? p.department.trim() : '';
      const pQuota = p?.quota;
      const pDesc = p?.description === undefined ? '' : p.description;
      const pReq = p?.requirements === undefined ? '' : p.requirements;

      if (!pName || pName.length > 120) details[`positions[${idx}].name`] = 'Position name is required (1-120 characters)';
      if (!pDept || pDept.length > 100) details[`positions[${idx}].department`] = 'Department is required (1-100 characters)';
      if (!Number.isInteger(pQuota) || pQuota < 1 || pQuota > 100) {
        details[`positions[${idx}].quota`] = 'Quota must be an integer between 1 and 100';
      }
      if (typeof pDesc !== 'string' || pDesc.length > 500) {
        details[`positions[${idx}].description`] = 'Description must be up to 500 characters';
      }
      if (typeof pReq !== 'string' || pReq.length > 500) {
        details[`positions[${idx}].requirements`] = 'Requirements must be up to 500 characters';
      }

      normalizedPositions.push({
        name: pName,
        department: pDept,
        quota: pQuota,
        description: pDesc,
        requirements: pReq,
      });
    });
  }

  if (Object.keys(details).length) {
    throw makeError(400, 'VALIDATION_ERROR', 'Invalid campaign data', details);
  }

  const { campaign, positions } = await createCampaignWithPositions(
    {
      name,
      clubName,
      description,
      instructions,
      applicationStartDate: body.applicationStartDate,
      applicationEndDate: body.applicationEndDate,
      interviewDate: body.interviewDate,
    },
    normalizedPositions
  );

  return mapCampaignRow(campaign, positions);
}

// --- Executive: Update campaign ---
export async function updateCampaign(campaignId, body) {
  const existing = await findCampaignById(campaignId);
  if (!existing) throw makeError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
  // TEMPORARY NEGATIVE TEST (PA#5): disable R7 lock check to verify CI fails
  // if (LOCKED_STATUSES.includes(existing.status)) {
  //   throw makeError(409, 'CAMPAIGN_LOCKED', 'Confirmed campaign cannot be modified');
  // }

  const details = {};
  const updates = {};

  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 150) {
      details.name = 'Campaign name must be 1-150 characters';
    } else updates.name = body.name.trim();
  }
  if (body.clubName !== undefined) {
    if (typeof body.clubName !== 'string' || !body.clubName.trim() || body.clubName.trim().length > 120) {
      details.clubName = 'Club name must be 1-120 characters';
    } else updates.clubName = body.clubName.trim();
  }
  if (body.description !== undefined) {
    if (typeof body.description !== 'string' || body.description.length > 1000) {
      details.description = 'Description must be up to 1000 characters';
    } else updates.description = body.description;
  }
  if (body.instructions !== undefined) {
    if (typeof body.instructions !== 'string' || body.instructions.length > 1000) {
      details.instructions = 'Instructions must be up to 1000 characters';
    } else updates.instructions = body.instructions;
  }
  if (body.applicationStartDate !== undefined) updates.applicationStartDate = body.applicationStartDate;
  if (body.applicationEndDate !== undefined) updates.applicationEndDate = body.applicationEndDate;
  if (body.interviewDate !== undefined) updates.interviewDate = body.interviewDate;

  if (
    body.applicationStartDate !== undefined ||
    body.applicationEndDate !== undefined ||
    body.interviewDate !== undefined
  ) {
    const startVal = updates.applicationStartDate ?? (existing.application_start_date instanceof Date ? existing.application_start_date.toISOString() : existing.application_start_date);
    const endVal = updates.applicationEndDate ?? (existing.application_end_date instanceof Date ? existing.application_end_date.toISOString() : existing.application_end_date);
    const interviewVal = updates.interviewDate ?? formatDateOnly(existing.interview_date);
    validateDateOrder(startVal, endVal, interviewVal, details);
  }

  if (Object.keys(details).length) {
    throw makeError(400, 'VALIDATION_ERROR', 'Invalid campaign data', details);
  }

  const updated = await updateCampaignById(campaignId, updates);
  const positions = await findPositionsByCampaign(campaignId);
  return mapCampaignRow(updated, positions);
}

// --- Executive: Positions CRUD ---
export async function addPosition(campaignId, body) {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) throw makeError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
  if (LOCKED_STATUSES.includes(campaign.status)) {
    throw makeError(409, 'CAMPAIGN_LOCKED', 'Confirmed campaign cannot be modified');
  }

  const details = {};
  const department = typeof body.department === 'string' ? body.department.trim() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const requirements = typeof body.requirements === 'string' ? body.requirements.trim() : '';
  const quota = body.quota;

  if (!department || department.length > 100) details.department = 'Department is required (1-100 characters)';
  if (!name || name.length > 120) details.name = 'Position name is required (1-120 characters)';
  if (!Number.isInteger(quota) || quota < 1 || quota > 100) details.quota = 'Quota must be an integer >= 1';
  if (!description || description.length > 500) details.description = 'Description is required (1-500 characters)';
  if (!requirements || requirements.length > 500) details.requirements = 'Requirements are required (1-500 characters)';

  if (Object.keys(details).length) {
    throw makeError(400, 'VALIDATION_ERROR', 'Invalid position data', details);
  }

  const created = await insertPosition(campaignId, { department, name, quota, description, requirements });
  return mapPositionRow(created);
}

export async function updatePosition(campaignId, positionId, body) {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) throw makeError(404, 'POSITION_NOT_FOUND', 'Position or campaign not found');
  if (LOCKED_STATUSES.includes(campaign.status)) {
    throw makeError(409, 'CAMPAIGN_LOCKED', 'Confirmed campaign cannot be modified');
  }

  const existing = await findPositionById(campaignId, positionId);
  if (!existing) throw makeError(404, 'POSITION_NOT_FOUND', 'Position not found');

  const details = {};
  const updates = {};

  if (body.department !== undefined) {
    if (typeof body.department !== 'string' || !body.department.trim() || body.department.trim().length > 100) {
      details.department = 'Department must be 1-100 characters';
    } else updates.department = body.department.trim();
  }
  if (body.name !== undefined) {
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 120) {
      details.name = 'Name must be 1-120 characters';
    } else updates.name = body.name.trim();
  }
  if (body.quota !== undefined) {
    if (!Number.isInteger(body.quota) || body.quota < 1 || body.quota > 100) {
      details.quota = 'Quota must be an integer >= 1';
    } else updates.quota = body.quota;
  }
  if (body.description !== undefined) {
    if (typeof body.description !== 'string' || body.description.length > 500) {
      details.description = 'Description must be up to 500 characters';
    } else updates.description = body.description;
  }
  if (body.requirements !== undefined) {
    if (typeof body.requirements !== 'string' || body.requirements.length > 500) {
      details.requirements = 'Requirements must be up to 500 characters';
    } else updates.requirements = body.requirements;
  }

  if (Object.keys(details).length) {
    throw makeError(400, 'VALIDATION_ERROR', 'Invalid position data', details);
  }

  const updated = await updatePositionById(campaignId, positionId, updates);
  return mapPositionRow(updated);
}

export async function removePosition(campaignId, positionId) {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) throw makeError(404, 'POSITION_NOT_FOUND', 'Position or campaign not found');

  const existing = await findPositionById(campaignId, positionId);
  if (!existing) throw makeError(404, 'POSITION_NOT_FOUND', 'Position not found');

  if (LOCKED_STATUSES.includes(campaign.status)) {
    throw makeError(409, 'POSITION_HAS_APPLICATIONS', 'Confirmed campaign positions cannot be deleted');
  }

  const appCount = await countApplicationsByPosition(positionId);
  if (appCount > 0) {
    throw makeError(409, 'POSITION_HAS_APPLICATIONS', 'Cannot delete a position that has applications');
  }

  await deletePositionById(campaignId, positionId);
}

// --- Slots: List / Create / Delete ---
export async function listCampaignSlots(campaignId, viewerRole) {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) throw makeError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');

  if (!isPubliclyVisible(campaign.status, viewerRole)) {
    throw makeError(403, 'FORBIDDEN', 'You cannot access slots for this campaign');
  }

  const slots = await findSlotsByCampaign(campaignId);
  return slots.map(mapSlotRow);
}

export async function createCampaignSlots(campaignId, body) {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) throw makeError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
  if (campaign.status !== 'DRAFT') {
    throw makeError(409, 'CAMPAIGN_LOCKED', 'Slots can only be added while the campaign is a draft');
  }

  if (!Array.isArray(body?.slots) || body.slots.length === 0) {
    throw makeError(400, 'VALIDATION_ERROR', 'Invalid slots payload', {
      slots: 'At least one slot is required',
    });
  }

  const campaignInterviewDate = formatDateOnly(campaign.interview_date);
  const details = {};
  const parsed = [];

  body.slots.forEach((s, idx) => {
    const start = parseIsoTimestamp(s?.startTime);
    const end = parseIsoTimestamp(s?.endTime);
    if (!start) details[`slots[${idx}].startTime`] = 'Valid ISO 8601 startTime is required';
    if (!end) details[`slots[${idx}].endTime`] = 'Valid ISO 8601 endTime is required';
    if (start && end && end.getTime() <= start.getTime()) {
      details[`slots[${idx}].endTime`] = 'endTime must be after startTime';
    }
    if (start && campaignInterviewDate && typeof s.startTime === 'string' && !s.startTime.startsWith(campaignInterviewDate)) {
      details[`slots[${idx}].startTime`] = `Slot must be on campaign interviewDate (${campaignInterviewDate})`;
    }
    if (start && end) {
      parsed.push({ startTime: s.startTime, endTime: s.endTime, startMs: start.getTime(), endMs: end.getTime() });
    }
  });

  if (Object.keys(details).length) {
    throw makeError(400, 'VALIDATION_ERROR', 'Invalid slots payload', details);
  }

  // Check overlap within submitted slots and against existing slots
  const existing = await findSlotsByCampaign(campaignId);
  const existingIntervals = existing.map((e) => ({
    startMs: new Date(e.start_time).getTime(),
    endMs: new Date(e.end_time).getTime(),
  }));

  const combined = [...existingIntervals];
  for (const s of parsed) {
    const overlaps = combined.some((other) => s.startMs < other.endMs && s.endMs > other.startMs);
    if (overlaps) {
      throw makeError(409, 'SLOT_OVERLAP', 'Interview slot overlaps with an existing slot');
    }
    combined.push({ startMs: s.startMs, endMs: s.endMs });
  }

  const inserted = await insertSlots(campaignId, parsed);
  return inserted.map(mapSlotRow);
}

export async function deleteCampaignSlot(campaignId, slotId) {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) throw makeError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
  if (campaign.status !== 'DRAFT') {
    throw makeError(409, 'CAMPAIGN_LOCKED', 'Slots can only be deleted while the campaign is a draft');
  }

  const slot = await findSlotById(campaignId, slotId);
  if (!slot) throw makeError(404, 'SLOT_NOT_FOUND', 'Interview slot not found');

  const used = await isSlotUsedInApplications(campaignId, slotId);
  if (used) {
    throw makeError(409, 'CAMPAIGN_LOCKED', 'Cannot delete an interview slot already selected by an applicant');
  }

  await deleteSlotById(campaignId, slotId);
}

// --- Executive: Lifecycle transitions (R1 open, close) ---
export async function openCampaign(campaignId) {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) throw makeError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
  if (campaign.status !== 'DRAFT') {
    throw makeError(409, 'INVALID_CAMPAIGN_STATE', 'Only a DRAFT campaign can be published');
  }

  const details = {};
  if (!campaign.name || !campaign.name.trim()) details.name = 'Campaign name is required';
  if (!campaign.club_name || !campaign.club_name.trim()) details.clubName = 'Club name is required';

  const startStr = campaign.application_start_date instanceof Date
    ? campaign.application_start_date.toISOString()
    : campaign.application_start_date;
  const endStr = campaign.application_end_date instanceof Date
    ? campaign.application_end_date.toISOString()
    : campaign.application_end_date;
  const interviewStr = formatDateOnly(campaign.interview_date);

  validateDateOrder(startStr, endStr, interviewStr, details);

  const positions = await findPositionsByCampaign(campaignId);
  if (!positions.length) {
    details.positions = 'Campaign must have at least one position before publishing';
  } else if (positions.some((p) => !Number.isInteger(p.quota) || p.quota < 1)) {
    details.positions = 'Every position must have a quota of at least 1';
  }

  if (Object.keys(details).length) {
    throw makeError(400, 'VALIDATION_ERROR', 'Campaign is incomplete and cannot be published', details);
  }

  const updated = await updateCampaignById(campaignId, { status: 'OPEN' });
  return { id: updated.id, status: updated.status };
}

export async function closeCampaign(campaignId) {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) throw makeError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
  if (campaign.status !== 'OPEN') {
    throw makeError(409, 'INVALID_CAMPAIGN_STATE', 'Only an OPEN campaign can be closed');
  }

  const updated = await updateCampaignById(campaignId, { status: 'CLOSED' });
  return { id: updated.id, status: updated.status };
}