// Application service (C5 submission, C6 tracking).
// Business rules from docs/api/applications.md and the brief:
//   R2 - validate before store (CV PDF <= 5 MB, statement <= 300 words,
//       availability slots from the campaign, campaign OPEN).
//   R3 - one application per applicant per position (409 duplicate).
//   S5 - secure CV upload (magic bytes, safe filenames, ownership on access).
import { hasAssignedConfirmedInterview } from '../repositories/interviewer.repository.js';
import { listConfirmedApplicantInterviewRows } from '../repositories/schedule.repository.js';
import {
  findApplicationByApplicantPosition,
  findApplicationById,
  insertApplication,
  listMyApplications as repoListMyApplications,
  listApplicationsForReview as repoListApplicationsForReview,
  updateScreening as repoUpdateScreening,
  getApplicationStatisticsByCampaign,
  listApplicationsForExport,
} from '../repositories/application.repository.js';
import { findCampaignById, findPositionsByCampaign } from '../repositories/campaign.repository.js';
import { findUserById } from '../repositories/user.repository.js';
import { getPool } from '../config/database.js';
import { getEffectiveApplicationTime } from '../config/application-clock.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const MAX_CV_SIZE = 5 * 1024 * 1024; // 5 MB
const MAX_MOTIVATION_WORDS = 300;
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads'));

function applicationCode(id) {
  const number = Number(String(id).replace(/^application_/, ''));
  return Number.isFinite(number) ? `A${String(number).padStart(2, '0')}` : `A${id}`;
}

function wordCount(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

function isPdfBuffer(buffer) {
  return Buffer.isBuffer(buffer) && buffer.length >= 5 && buffer.subarray(0, 5).toString('latin1') === '%PDF-';
}

function safeStorageName() {
  // Accepted files are always PDFs (validated by magic bytes), so store every
  // CV under a server-made-up name with a .pdf extension. The original name is
  // never used in a storage path (no path traversal).
  return `${crypto.randomBytes(12).toString('hex')}.pdf`;
}

function mapApplicationListRow(row) {
  return {
    id: row.id,
    applicationCode: applicationCode(row.id),
    campaignId: row.campaign_id,
    campaignName: row.campaign_name || '',
    positionId: row.position_id,
    positionName: row.position_name || '',
    studentId: row.student_id,
    fullName: row.full_name,
    email: row.email,
    status: row.status,
    submittedAt: row.submitted_at,
    interview: null,
  };
}

function mapApplicationDetailRow(row, includeNotes) {
  const availabilitySlotIds = row.availability_slot_ids
    ? (Array.isArray(row.availability_slot_ids)
      ? row.availability_slot_ids
      : JSON.parse(row.availability_slot_ids))
    : [];

  const data = {
    id: row.id,
    applicationCode: applicationCode(row.id),
    campaignId: row.campaign_id,
    campaignName: row.campaign_name || '',
    positionId: row.position_id,
    positionName: row.position_name || '',
    studentId: row.student_id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    cvUrl: `/api/applications/${row.id}/cv`,
    cvFileName: row.cv_file_name,
    cvSizeBytes: row.cv_size_bytes,
    motivationStatement: row.motivation_statement,
    availabilitySlotIds: availabilitySlotIds,
    status: row.status,
    submittedAt: row.submitted_at,
    interview: null,
  };

  if (includeNotes) {
    data.internalNotes = row.internal_notes || '';
  }
  return data;
}

/**
 * C6 - List the authenticated Applicant's applications.
 * The list shape matches docs/api/applications.md (no internalNotes, no applicantId).
 */
export async function getMyApplications({ applicantId, status, page, limit }) {
  const { items, totalItems } = await repoListMyApplications({
    applicantId,
    status,
    page,
    limit,
  });

  const interviewRows = await listConfirmedApplicantInterviewRows(
    items.map((item) => item.id)
  );
  const interviewsByApplication = new Map(
    interviewRows.map((row) => [row.application_id, row])
  );

  return {
    items: items.map((row) => ({
      ...mapApplicationListRow(row),
      interview: mapConfirmedInterview(
        interviewsByApplication.get(row.id)
      ),
    })),
    pagination: {
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit) || 0,
    },
  };
}

/**
 * C6 - Read one application with ownership / authorization checks.
 * viewerUser: { id, role } from the authenticated token.
 */
export async function getApplicationDetail(applicationId, viewerUser) {
  const app = await findApplicationById(applicationId);
  if (!app) return { kind: 'NOT_FOUND' };

  const isExecutive = viewerUser.role === 'EXECUTIVE';
  const isApplicantOwner = viewerUser.role === 'APPLICANT' && viewerUser.id === app.applicant_id;

  if (!isExecutive && !isApplicantOwner) {
    const isAssignedInterviewer =
      viewerUser.role === 'INTERVIEWER' &&
      await hasAssignedConfirmedInterview(applicationId, viewerUser.id);

    if (!isAssignedInterviewer) {
      return { kind: 'FORBIDDEN' };
    }
  }

  const interviewRows = await listConfirmedApplicantInterviewRows(
    [applicationId]
  );
  const data = mapApplicationDetailRow(app, isExecutive);
  data.interview = mapConfirmedInterview(interviewRows[0]);

  return {
    kind: 'OK',
    data,
    storageName: app.cv_storage_name,
  };
}

/**
 * C5 - Submit an application with a CV.
 * Runs in a transaction: generate ID, store CV, insert application. On any
 * failure the uploaded CV file is removed so nothing is left stored (S5, R2).
 */
export async function submitApplication(applicantUser, fields, cvFile) {
  const {
    campaignId, positionId, studentId, fullName, email, phone,
    motivationStatement, availabilitySlotIdsRaw,
  } = fields;

  // --- 1. Required fields ---
  const details = {};
  const requiredFields = {
    campaignId, positionId, studentId, fullName, email, phone,
    motivationStatement, availabilitySlotIds: availabilitySlotIdsRaw,
  };
  for (const [key, value] of Object.entries(requiredFields)) {
    if (typeof value !== 'string' || !value.trim()) {
      details[key] = 'A non-empty string is required';
    }
  }
  if (!details.studentId && (studentId.trim().length < 4 || studentId.trim().length > 20)) {
    details.studentId = 'Must be 4–20 characters';
  }
  if (!details.fullName && fullName.trim().length > 150) {
    details.fullName = 'Must be at most 150 characters';
  }
  if (!details.email && (
    email.trim().length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  )) {
    details.email = 'Must be a valid email address of at most 254 characters';
  }
  if (!details.phone && (phone.trim().length < 8 || phone.trim().length > 20)) {
    details.phone = 'Must be 8–20 characters';
  }
  if (!cvFile) details.cv = 'This field is required';
  if (Object.keys(details).length) {
    const error = new Error('Validation failed');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = details;
    throw error;
  }

  // --- 2. Campaign exists ---
  const campaign = await findCampaignById(campaignId);
  if (!campaign) {
    const error = new Error('Campaign not found');
    error.status = 404;
    error.code = 'CAMPAIGN_NOT_FOUND';
    throw error;
  }

  // --- 3. Position exists and belongs to campaign ---
  const positions = await findPositionsByCampaign(campaignId);
  const position = positions.find((p) => p.id === positionId);
  if (!position) {
    const error = new Error('Position not found');
    error.status = 404;
    error.code = 'POSITION_NOT_FOUND';
    throw error;
  }

  // --- 4. availabilitySlotIds: parse, non-empty, exist & belong to campaign ---
  let parsedSlots;
  try {
    parsedSlots = JSON.parse(availabilitySlotIdsRaw);
  } catch {
    const error = new Error('Validation failed');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = { availabilitySlotIds: 'Must be a valid JSON array of slot IDs.' };
    throw error;
  }
  if (!Array.isArray(parsedSlots) || parsedSlots.length === 0) {
    const error = new Error('Validation failed');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = { availabilitySlotIds: 'At least one interview slot must be selected.' };
    throw error;
  }
  // Use the slots table to check campaign slot membership.
  const { rows: slotRows } = await getPool().query(
    'SELECT id FROM slots WHERE campaign_id = $1',
    [campaignId]
  );
  const validSlotIds = new Set(slotRows.map((s) => s.id));
  if (
    new Set(parsedSlots).size !== parsedSlots.length ||
    parsedSlots.some((id) => !validSlotIds.has(id))
  ) {
    const error = new Error('Validation failed');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = {
      availabilitySlotIds: 'One or more interview slots do not exist or do not belong to this campaign.',
    };
    throw error;
  }

  // --- 5. Campaign must be OPEN ---
    const effectiveTime = getEffectiveApplicationTime();
  const startsAt = new Date(campaign.application_start_date).getTime();
  const endsAt = new Date(campaign.application_end_date).getTime();
  const isWithinApplicationPeriod = effectiveTime >= startsAt && effectiveTime <= endsAt;

  if (campaign.status !== 'OPEN' || !isWithinApplicationPeriod) {
    const error = new Error('The campaign is not accepting applications');
    error.status = 409;
    error.code = 'CAMPAIGN_CLOSED';
    throw error;
  }

  // --- 6. CV: magic bytes (%PDF-), not name or declared MIME (S5) ---
  if (!isPdfBuffer(cvFile.buffer)) {
    const error = new Error('CV must be a PDF file');
    error.status = 400;
    error.code = 'INVALID_CV_FORMAT';
    throw error;
  }

  // --- 8. CV: size <= 5 MB ---
  if (cvFile.size > MAX_CV_SIZE) {
    const error = new Error('CV must not exceed 5 MB');
    error.status = 400;
    error.code = 'CV_TOO_LARGE';
    throw error;
  }

  // --- 9. Motivation statement <= 300 words ---
  if (wordCount(motivationStatement) > MAX_MOTIVATION_WORDS) {
    const error = new Error('Motivation statement must not exceed 300 words');
    error.status = 400;
    error.code = 'MOTIVATION_TOO_LONG';
    throw error;
  }

  // --- 10. Duplicate application (one per applicant per position) ---
  const existing = await findApplicationByApplicantPosition(campaignId, positionId, applicantUser.id);
  if (existing) {
    const error = new Error('You have already applied for this position. Open the existing application.');
    error.status = 409;
    error.code = 'APPLICATION_ALREADY_EXISTS';
    error.existingApplicationId = existing.id;
    error.existingApplicationCode = applicationCode(existing.id);
    throw error;
  }

  // --- 11. Create in a transaction: store CV + insert application ---
  const storageName = safeStorageName();
  const storagePath = path.join(UPLOAD_DIR, storageName);
  const id = await generateApplicationId();

  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    // The upload folder is not version-controlled (it holds user files), so
    // create it on demand instead of failing with ENOENT on a fresh clone.
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    // Write the CV file before the commit so it exists; if the DB write fails
    // we remove it in the catch block (nothing is left stored).
    fs.writeFileSync(storagePath, cvFile.buffer);

    const submittedAt = new Date().toISOString();
    await client.query(
      `INSERT INTO applications (
        id, campaign_id, position_id, applicant_id, student_id, full_name, email,
        phone, cv_file_name, cv_size_bytes, cv_storage_name, motivation_statement,
        availability_slot_ids, status, submitted_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [
        id, campaignId, positionId, applicantUser.id, studentId, fullName, email,
        phone, String(cvFile.originalname || 'cv.pdf').slice(0, 255), cvFile.size, storageName,
        motivationStatement, JSON.stringify(parsedSlots), 'PENDING', submittedAt,
      ]
    );

    await client.query('COMMIT');
    return {
      id,
      applicationCode: applicationCode(id),
      campaignId,
      positionId,
      applicantId: applicantUser.id,
      status: 'PENDING',
      submittedAt,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    // Clean up the uploaded file so a failed submission leaves nothing stored.
    try {
      if (fs.existsSync(storagePath)) fs.unlinkSync(storagePath);
    } catch {}
    // A concurrent submission can hit the unique index; surface it as the
    // contract's duplicate error instead of a 500.
    if (error.code === '23505') {
      const existing = await findApplicationByApplicantPosition(campaignId, positionId, applicantUser.id);
      const dup = new Error('You have already applied for this position. Open the existing application.');
      dup.status = 409;
      dup.code = 'APPLICATION_ALREADY_EXISTS';
      if (existing) {
        dup.existingApplicationId = existing.id;
        dup.existingApplicationCode = applicationCode(existing.id);
      }
      throw dup;
    }
    throw error;
  } finally {
    client.release();
  }
}

async function generateApplicationId() {
  const { rows } = await getPool().query(
    'SELECT COALESCE(MAX(CAST(substring(id, \'\\d+\') AS INTEGER)), 0) AS n FROM applications'
  );
  const next = Number.parseInt(rows[0].n, 10) + 1;
  return `application_${String(next).padStart(3, '0')}`;
}

function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * C7 - List applications for Executive screening (supports filter, search, sort, pagination).
 */
export async function listApplicationsForReview({
  campaignId, positionId, status, search, sortBy, order, page, limit,
}) {
  // S1: sort field and direction are allowlisted before any SQL is built.
  const sortDetails = {};
  if (sortBy !== undefined && !['submittedAt', 'fullName', 'status'].includes(sortBy)) {
    sortDetails.sortBy = 'Must be submittedAt, fullName or status';
  }
  if (order !== undefined && !['asc', 'desc'].includes(order)) {
    sortDetails.order = 'Must be asc or desc';
  }
  if (Object.keys(sortDetails).length) {
    const error = new Error('Validation failed');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = sortDetails;
    throw error;
  }

  const { items, totalItems } = await repoListApplicationsForReview({
    campaignId,
    positionId,
    status,
    search,
    sortBy,
    order,
    page,
    limit,
  });

  return {
    items: items.map((row) => ({
      id: row.id,
      applicationCode: applicationCode(row.id),
      applicantId: row.applicant_id,
      studentId: row.student_id,
      fullName: row.full_name,
      email: row.email,
      positionId: row.position_id,
      positionName: row.position_name || '',
      campaignId: row.campaign_id,
      campaignName: row.campaign_name,
      status: row.status,
      submittedAt: row.submitted_at instanceof Date ? row.submitted_at.toISOString() : row.submitted_at,
    })),
    pagination: {
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit) || 0,
    },
  };
}

/**
 * C7, R4, R7 - Update screening status & internal notes for one application.
 */
export async function screenApplication(applicationId, body) {
  const details = {};
  const status = body?.status;
  const hasNotes = body?.internalNotes !== undefined;
  const internalNotes = body?.internalNotes;

  if (!['SHORTLISTED', 'REJECTED'].includes(status)) {
    details.status = 'Must be SHORTLISTED or REJECTED';
  }
  if (hasNotes && (typeof internalNotes !== 'string' || internalNotes.length > 2000)) {
    details.internalNotes = 'Must be a string of 0-2000 characters';
  }
  if (Object.keys(details).length) {
    const error = new Error('Validation failed');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = details;
    throw error;
  }

  const app = await findApplicationById(applicationId);
  if (!app) {
    const error = new Error('Application not found');
    error.status = 404;
    error.code = 'APPLICATION_NOT_FOUND';
    throw error;
  }

  const campaign = await findCampaignById(app.campaign_id);
  if (campaign && ['CONFIRMED', 'COMPLETED'].includes(campaign.status)) {
    const error = new Error('Campaign is confirmed and applications are read-only');
    error.status = 409;
    error.code = 'APPLICATION_LOCKED';
    throw error;
  }

  const nextNotes = hasNotes ? internalNotes : (app.internal_notes || '');
  const updated = await repoUpdateScreening(applicationId, status, nextNotes);

  return {
    id: updated.id,
    applicationCode: applicationCode(updated.id),
    status: updated.status,
    internalNotes: updated.internal_notes || '',
    reviewedAt: updated.reviewed_at instanceof Date ? updated.reviewed_at.toISOString() : updated.reviewed_at,
  };
}

function mapConfirmedInterview(row) {
  if (!row) return null;

  return {
    date: row.date,
    startTime: row.start_time.toISOString(),
    endTime: row.end_time.toISOString(),
    room: {
      id: row.room_id,
      name: row.room_name,
    },
    status: row.status,
  };
}

/**
 * C7 - Application statistics for a campaign.
 */
export async function getApplicationStatistics(campaignId) {
  if (!campaignId || typeof campaignId !== 'string' || !campaignId.trim()) {
    const error = new Error('Validation failed');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = { campaignId: 'campaignId query parameter is required' };
    throw error;
  }

  const campaign = await findCampaignById(campaignId.trim());
  if (!campaign) {
    const error = new Error('Campaign not found');
    error.status = 404;
    error.code = 'CAMPAIGN_NOT_FOUND';
    throw error;
  }

  const stats = await getApplicationStatisticsByCampaign(campaign.id);
  return {
    campaignId: campaign.id,
    totalApplications: stats.total,
    pending: stats.pending,
    shortlisted: stats.shortlisted,
    rejected: stats.rejected,
  };
}

/**
 * C7 - Export applications for a campaign as CSV (never includes internalNotes).
 */
export async function exportApplicationsCsv({ campaignId, status }) {
  if (!campaignId || typeof campaignId !== 'string' || !campaignId.trim()) {
    const error = new Error('Validation failed');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = { campaignId: 'campaignId query parameter is required' };
    throw error;
  }

  const campaign = await findCampaignById(campaignId.trim());
  if (!campaign) {
    const error = new Error('Campaign not found');
    error.status = 404;
    error.code = 'CAMPAIGN_NOT_FOUND';
    throw error;
  }

  const rows = await listApplicationsForExport({ campaignId: campaign.id, status });
  const header = 'applicationCode,studentId,fullName,email,positionName,status,submittedAt';
  const lines = rows.map((r) => [
    applicationCode(r.id),
    r.student_id,
    r.full_name,
    r.email,
    r.position_name,
    r.status,
    r.submitted_at instanceof Date ? r.submitted_at.toISOString() : r.submitted_at,
  ].map(csvEscape).join(','));

  return [header, ...lines].join('\n');
}

// Expose helpers and storage directory for controllers and tests.
export { applicationCode, wordCount, isPdfBuffer, safeStorageName, UPLOAD_DIR };
