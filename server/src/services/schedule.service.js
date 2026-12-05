import { findCampaignById } from '../repositories/campaign.repository.js';
import {
  findScheduleByCampaign,
  listScheduleEntryRows,
  replaceDraftSchedule,
  updateDraftScheduleEntry,
  saveDraftSchedule,
  confirmCampaignSchedule,
  completeInterviewEntry,
  completeCampaignIfReady,
} from '../repositories/schedule.repository.js';

function httpError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function applicationCode(applicationId) {
  const match = /^application_(\d+)$/.exec(applicationId);
  return match
    ? `A${String(Number(match[1])).padStart(2, '0')}`
    : applicationId;
}

function overlaps(first, second) {
  return (
    first.start_time &&
    first.end_time &&
    second.start_time &&
    second.end_time &&
    first.start_time < second.end_time &&
    second.start_time < first.end_time
  );
}

export async function getSchedule(campaignId) {
  const campaign = await findCampaignById(campaignId);
  if (!campaign) {
    throw httpError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
  }

  const schedule = await findScheduleByCampaign(campaignId);
  if (!schedule) {
    throw httpError(404, 'SCHEDULE_NOT_FOUND', 'Schedule not found');
  }

  const rows = await listScheduleEntryRows(campaignId);

  const entries = rows.map((row) => {
    const conflicting = rows.filter((other) =>
      other.id !== row.id &&
      overlaps(row, other) &&
      (
        row.applicant_id === other.applicant_id ||
        (row.interviewer_id && row.interviewer_id === other.interviewer_id) ||
        (row.room_id && row.room_id === other.room_id)
      )
    );

    return {
      id: row.id,
      applicationId: row.application_id,
      applicationCode: applicationCode(row.application_id),
      applicantName: row.applicant_name,
      positionId: row.position_id,
      positionName: row.position_name,
      interviewer: row.interviewer_id
        ? { id: row.interviewer_id, fullName: row.interviewer_name }
        : null,
      room: row.room_id
        ? { id: row.room_id, name: row.room_name }
        : null,
      startTime: row.start_time?.toISOString() ?? null,
      endTime: row.end_time?.toISOString() ?? null,
      status: row.status,
      reason: row.reason,
      conflictWith: conflicting.map((other) => other.id),
      conflictReason: conflicting.length
        ? 'Applicant, interviewer or room overlaps another interview'
        : null,
    };
  });

  const count = (status) =>
    entries.filter((entry) => entry.status === status).length;

  return {
    campaignId: schedule.campaign_id,
    date: schedule.date,
    startTime: schedule.window_start,
    endTime: schedule.window_end,
    slotDuration: schedule.slot_duration,
    status: schedule.status,
    entries,
    summary: {
      total: entries.length,
      proposed: count('PROPOSED'),
      conflict: count('CONFLICT'),
      unassigned: count('UNASSIGNED'),
      confirmed: count('CONFIRMED'),
      completed: count('COMPLETED'),
    },
  };
}

function invalid(message) {
  return httpError(400, 'VALIDATION_ERROR', message);
}

export async function generateSchedule(campaignId, body) {
  const { date, startTime, endTime, slotDuration } = body ?? {};
  const validTime = (value) =>
    typeof value === 'string' &&
    /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

  if (
    typeof date !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !validTime(startTime) ||
    !validTime(endTime) ||
    startTime >= endTime ||
    ![15, 20, 30].includes(slotDuration)
  ) {
    throw invalid('Invalid schedule date, window or slotDuration');
  }

  const settings = { date, startTime, endTime, slotDuration };

  const entries = await replaceDraftSchedule(
    campaignId,
    settings,
    ({
      campaign,
      existingStatus,
      applications,
      slots,
      assignments,
      availability,
      rooms,
      otherReservations,
    }) => {
      if (!campaign) {
        throw httpError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
      }

      if (
        ['CONFIRMED', 'COMPLETED'].includes(campaign.status) ||
        existingStatus === 'CONFIRMED'
      ) {
        throw httpError(
          409,
          'SCHEDULE_ALREADY_CONFIRMED',
          'Schedule is already confirmed'
        );
      }

      if (campaign.status !== 'CLOSED') {
        throw httpError(
          409,
          'CAMPAIGN_NOT_CLOSED',
          'Campaign application period is not closed'
        );
      }

      if (date !== campaign.interview_date) {
        throw invalid('date must match the campaign interview date');
      }

      if (applications.length === 0) {
        throw invalid('No shortlisted applications to schedule');
      }

      const durationMs = slotDuration * 60 * 1000;
      const firstMs = Date.parse(`${date}T${startTime}:00+07:00`);
      const lastMs = Date.parse(`${date}T${endTime}:00+07:00`);

      if (
        !Number.isFinite(firstMs) ||
        !Number.isFinite(lastMs) ||
        firstMs + durationMs > lastMs
      ) {
        throw invalid('Schedule window is shorter than one interview');
      }

      const slotById = new Map(slots.map((slot) => [slot.id, slot]));
      const booked = otherReservations.map((reservation) => ({
        at: reservation.start_time.getTime(),
        endsAt: reservation.end_time.getTime(),
        applicantId: null, // Applicant conflicts are campaign-scoped.
        interviewerId: reservation.interviewer_id,
        roomId: reservation.room_id,
      }));

      // Schedule applicants with fewer choices first. A02 has only
      // slot_001; A01 can use slot_001 or slot_003.
      const ordered = [...applications].sort((a, b) => {
        const countA = Array.isArray(a.availability_slot_ids)
          ? a.availability_slot_ids.length : 0;
        const countB = Array.isArray(b.availability_slot_ids)
          ? b.availability_slot_ids.length : 0;

        return countA - countB || a.id.localeCompare(b.id);
      });

      return ordered.map((application) => {
        const selected = (
          Array.isArray(application.availability_slot_ids)
            ? application.availability_slot_ids
            : []
        )
          .map((id) => slotById.get(id))
          .filter(Boolean);

        const qualified = assignments
          .filter((row) => row.position_id === application.position_id)
          .map((row) => row.interviewer_id);

        let choice = null;
        let applicantHadSlot = false;
        let sharedAvailability = false;

        for (
          let at = firstMs;
          at + durationMs <= lastMs && !choice;
          at += durationMs
        ) {
          const endsAt = at + durationMs;

          const applicantFree = selected.some(
            (slot) =>
              slot.start_time.getTime() <= at &&
              endsAt <= slot.end_time.getTime()
          );
          if (!applicantFree) continue;
          applicantHadSlot = true;

          for (const interviewerId of qualified) {
            const interviewerFree = availability.some(
              (interval) =>
                interval.interviewer_id === interviewerId &&
                interval.start_time.getTime() <= at &&
                endsAt <= interval.end_time.getTime()
            );
            if (!interviewerFree) continue;
            sharedAvailability = true;

            for (const room of rooms) {
              const conflict = booked.some(
                (other) =>
                  at < other.endsAt &&
                  other.at < endsAt &&
                  (
                    other.applicantId === application.applicant_id ||
                    other.interviewerId === interviewerId ||
                    other.roomId === room.id
                  )
              );

              if (!conflict) {
                choice = { at, endsAt, interviewerId, roomId: room.id };
                break;
              }
            }

            if (choice) break;
          }
        }

        const id = `interview_${application.id.replace(/^application_/, '')}`;

        if (!choice) {
          const reason = qualified.length === 0
            ? 'No interviewer is assigned to this position'
            : !applicantHadSlot
              ? 'Applicant has no selected slot in the schedule window'
              : !sharedAvailability
                ? 'Applicant and interviewer have no common availability'
                : 'No conflict-free interviewer and room combination';

          return {
            id,
            applicationId: application.id,
            interviewerId: null,
            roomId: null,
            startTime: null,
            endTime: null,
            status: 'UNASSIGNED',
            reason,
          };
        }

        booked.push({
          at: choice.at,
          endsAt: choice.endsAt,
          applicantId: application.applicant_id,
          interviewerId: choice.interviewerId,
          roomId: choice.roomId,
        });

        return {
          id,
          applicationId: application.id,
          interviewerId: choice.interviewerId,
          roomId: choice.roomId,
          startTime: new Date(choice.at).toISOString(),
          endTime: new Date(choice.endsAt).toISOString(),
          status: 'PROPOSED',
          reason: null,
        };
      });
    }
  );

  const count = (status) =>
    entries.filter((entry) => entry.status === status).length;

  return {
    campaignId,
    date,
    startTime,
    endTime,
    slotDuration,
    status: 'DRAFT',
    summary: {
      total: entries.length,
      proposed: count('PROPOSED'),
      conflict: count('CONFLICT'),
      unassigned: count('UNASSIGNED'),
      confirmed: 0,
      completed: 0,
    },
  };
}

export async function editScheduleEntry(
  campaignId,
  entryId,
  body,
  applicationId = null,
  { rejectConflicts = false } = {}
) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    Object.keys(body).length === 0
  ) {
    throw invalid('Provide at least one assignment field');
  }

  const allowed = new Set([
    'startTime',
    'endTime',
    'interviewerId',
    'roomId',
  ]);

  if (Object.keys(body).some((key) => !allowed.has(key))) {
    throw invalid('Unknown assignment field');
  }

  await updateDraftScheduleEntry(
    campaignId,
    entryId,
    ({
      campaign,
      schedule,
      entry,
      application,
      slots,
      assignments,
      availability,
      rooms,
      otherEntries,
    }) => {
      if (!campaign) {
        throw httpError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
      }

      if (!schedule) {
        throw httpError(404, 'SCHEDULE_NOT_FOUND', 'Schedule not found');
      }

      if (
        schedule.status === 'CONFIRMED' ||
        ['CONFIRMED', 'COMPLETED'].includes(campaign.status)
      ) {
        throw httpError(
          409,
          'SCHEDULE_ALREADY_CONFIRMED',
          'Confirmed schedule cannot be edited'
        );
      }

      if (applicationId) {
        if (!application || application.campaign_id !== campaignId) {
          throw httpError(
            404,
            'APPLICATION_NOT_FOUND',
            'Application not found'
          );
        }

        if (application.status !== 'SHORTLISTED') {
          throw httpError(
            409,
            'APPLICATION_NOT_SHORTLISTED',
            'Application is not shortlisted'
          );
        }

        if (entry && entry.status !== 'UNASSIGNED') {
          throw httpError(
            409,
            'APPLICATION_ALREADY_SCHEDULED',
            'Application already has an assigned interview'
          );
        }
      } else if (!entry) {
        throw httpError(404, 'ENTRY_NOT_FOUND', 'Interview entry not found');
      }

      // Khi application chưa có entry, dùng dữ liệu application để
      // kiểm tra trước khi repository tạo entry mới.
      const workingEntry = entry ?? {
        interviewer_id: null,
        room_id: null,
        start_time: null,
        end_time: null,
        applicant_id: application.applicant_id,
        position_id: application.position_id,
        availability_slot_ids: application.availability_slot_ids,
      };

      const interviewerId = body.interviewerId ?? workingEntry.interviewer_id;
      const roomId = body.roomId ?? workingEntry.room_id;
      const startValue = body.startTime ?? workingEntry.start_time;
      const endValue = body.endTime ?? workingEntry.end_time;
      // Không cho phép dùng null để xóa một phần của buổi đã xếp.
      for (const field of Object.keys(body)) {
        if (body[field] === null || body[field] === '') {
          throw invalid(`${field} cannot be empty`);
        }
      }

      if (
        typeof interviewerId !== 'string' ||
        typeof roomId !== 'string' ||
        !startValue ||
        !endValue
      ) {
        throw invalid(
          'An assignment requires startTime, endTime, interviewerId and roomId'
        );
      }

      const parseTime = (value, field) => {
        if (value instanceof Date) {
          return value.getTime();
        }

        if (
          typeof value !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
        ) {
          throw invalid(`${field} must be an ISO 8601 time with timezone`);
        }

        const milliseconds = Date.parse(value);
        if (!Number.isFinite(milliseconds)) {
          throw invalid(`${field} is not a valid time`);
        }

        return milliseconds;
      };

      const startMs = parseTime(startValue, 'startTime');
      const endMs = parseTime(endValue, 'endTime');

      if (
        endMs <= startMs ||
        endMs - startMs !== schedule.slot_duration * 60_000
      ) {
        throw invalid('Interview length must match slotDuration');
      }

      // Lịch mẫu dùng ngày/giờ Việt Nam (+07:00), giống generateSchedule.
      const dayInVietnam = new Date(startMs + 7 * 60 * 60_000)
        .toISOString()
        .slice(0, 10);
      const windowStart = Date.parse(
        `${schedule.date}T${schedule.window_start}:00+07:00`
      );
      const windowEnd = Date.parse(
        `${schedule.date}T${schedule.window_end}:00+07:00`
      );

      if (
        dayInVietnam !== schedule.date ||
        startMs < windowStart ||
        endMs > windowEnd
      ) {
        throw invalid('Interview must remain within the schedule window');
      }

      const selectedIds = Array.isArray(workingEntry.availability_slot_ids)
        ? workingEntry.availability_slot_ids
        : [];

      const applicantAvailable = slots.some(
        (slot) =>
          selectedIds.includes(slot.id) &&
          slot.start_time.getTime() <= startMs &&
          endMs <= slot.end_time.getTime()
      );

      if (!applicantAvailable) {
        throw httpError(
          409,
          'NO_AVAILABLE_SLOT',
          'The applicant is not available at this time'
        );
      }

      const qualified = assignments.some(
        (assignment) =>
          assignment.interviewer_id === interviewerId &&
          assignment.position_id === workingEntry.position_id
      );

      if (!qualified) {
        throw applicationId
          ? httpError(
              409,
              'INTERVIEWER_NOT_QUALIFIED',
              'Interviewer is not assigned to this position'
            )
          : invalid('Interviewer is not assigned to this position');
      }

      const interviewerAvailable = availability.some(
        (interval) =>
          interval.interviewer_id === interviewerId &&
          interval.start_time.getTime() <= startMs &&
          endMs <= interval.end_time.getTime()
      );

      if (!interviewerAvailable) {
        throw httpError(
          409,
          'NO_AVAILABLE_SLOT',
          'The interviewer is not available at this time'
        );
      }

      if (!rooms.some((room) => room.id === roomId)) {
        throw invalid('Room does not exist');
      }

      const overlapping = otherEntries.filter(
        (other) =>
          other.start_time &&
          other.end_time &&
          startMs < other.end_time.getTime() &&
          other.start_time.getTime() < endMs &&
          (
            (other.campaign_id === campaignId &&
              other.applicant_id === workingEntry.applicant_id) ||
            other.interviewer_id === interviewerId ||
            other.room_id === roomId
          )
      );

      // A confirmed interview in another campaign is a real double booking:
      // refuse it and keep the current draft untouched. Same-campaign
      // overlaps are stored as CONFLICT by the repository so the Executive
      // can see and resolve them (rubric R6).
      const crossCampaign = overlapping.some(
        (other) => other.campaign_id !== campaignId
      );

      if (crossCampaign || (rejectConflicts && overlapping.length > 0)) {
        throw httpError(
          409,
          'SCHEDULE_CONFLICT',
          'The assignment overlaps another interview'
        );
      }

      return {
        interviewerId,
        roomId,
        startTime: new Date(startMs).toISOString(),
        endTime: new Date(endMs).toISOString(),
      };
    },
    applicationId
  );

  // Đọc lại sau khi transaction hoàn tất để summary và conflictWith
  // phản ánh dữ liệu mới nhất.
  return getSchedule(campaignId);
}

export async function assignScheduleEntry(campaignId, body) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body) ||
    typeof body.applicationId !== 'string' ||
    !body.applicationId.trim() ||
    typeof body.startTime !== 'string' ||
    typeof body.endTime !== 'string' ||
    typeof body.interviewerId !== 'string' ||
    !body.interviewerId.trim() ||
    typeof body.roomId !== 'string' ||
    !body.roomId.trim()
  ) {
    throw invalid(
      'applicationId, startTime, endTime, interviewerId and roomId are required'
    );
  }

  const allowed = new Set([
    'applicationId',
    'startTime',
    'endTime',
    'interviewerId',
    'roomId',
  ]);

  if (Object.keys(body).some((key) => !allowed.has(key))) {
    throw invalid('Unknown assignment field');
  }

  return editScheduleEntry(
    campaignId,
    null,
    {
      startTime: body.startTime,
      endTime: body.endTime,
      interviewerId: body.interviewerId,
      roomId: body.roomId,
    },
    body.applicationId
  );
}

export async function saveSchedule(campaignId) {
  const savedAt = await saveDraftSchedule(
    campaignId,
    ({ campaign, schedule }) => {
      if (!campaign) {
        throw httpError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
      }

      if (!schedule) {
        throw httpError(404, 'SCHEDULE_NOT_FOUND', 'Schedule not found');
      }

      if (
        schedule.status === 'CONFIRMED' ||
        ['CONFIRMED', 'COMPLETED'].includes(campaign.status)
      ) {
        throw httpError(
          409,
          'SCHEDULE_ALREADY_CONFIRMED',
          'Confirmed schedule cannot be saved as a draft'
        );
      }
    }
  );

  return {
    campaignId,
    status: 'DRAFT',
    savedAt: savedAt.toISOString(),
  };
}

export async function exportScheduleCsv(campaignId) {
  const schedule = await getSchedule(campaignId);

  const csvCell = (value) => {
    const raw = String(value ?? '');

    // Tránh tên do người dùng nhập bị Excel hiểu thành công thức.
    const safe = /^[\s\u0000-\u001f]*[=+\-@]/.test(raw)
      ? `'${raw}`
      : raw;

    return `"${safe.replaceAll('"', '""')}"`;
  };

  const columns = [
    'applicationCode',
    'applicantName',
    'positionName',
    'interviewerName',
    'roomName',
    'startTime',
    'endTime',
    'status',
  ];

  const rows = schedule.entries.map((entry) => [
    entry.applicationCode,
    entry.applicantName,
    entry.positionName,
    entry.interviewer?.fullName,
    entry.room?.name,
    entry.startTime,
    entry.endTime,
    entry.status,
  ]);

  // BOM giúp Excel trên Windows nhận tiếng Việt UTF-8.
  return '\uFEFF' + [
    columns.map(csvCell).join(','),
    ...rows.map((row) => row.map(csvCell).join(',')),
  ].join('\r\n') + '\r\n';
}

export async function confirmSchedule(campaignId) {
  await confirmCampaignSchedule(
    campaignId,
    ({
      campaign,
      schedule,
      applications,
      interviews,
      slots,
      assignments,
      availability,
      rooms,
      otherReservations,
    }) => {
      if (!campaign) {
        throw httpError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
      }

      const shortlisted = applications.filter(
        (application) => application.status === 'SHORTLISTED'
      );

      const unreviewedApplications = applications
        .filter((application) => application.status === 'PENDING')
        .map((application) => applicationCode(application.id));

      const conflicts = new Set();
      const unassigned = new Set();
      const roomIds = new Set(rooms.map((room) => room.id));
      const dateMatches = schedule?.date === campaign.interview_date;

      const windowStart = schedule
        ? Date.parse(
            `${schedule.date}T${schedule.window_start}:00+07:00`
          )
        : NaN;
      const windowEnd = schedule
        ? Date.parse(
            `${schedule.date}T${schedule.window_end}:00+07:00`
          )
        : NaN;

      for (const application of shortlisted) {
        const matching = interviews.filter(
          (interview) => interview.application_id === application.id
        );
        const code = applicationCode(application.id);

        if (matching.length !== 1 || !schedule) {
          unassigned.add(code);
          continue;
        }

        const interview = matching[0];

        if (interview.status === 'CONFLICT') {
          conflicts.add(code);
          continue;
        }

        if (
          interview.status !== 'PROPOSED' ||
          !interview.interviewer_id ||
          !interview.room_id ||
          !interview.start_time ||
          !interview.end_time
        ) {
          unassigned.add(code);
          continue;
        }

        const start = interview.start_time.getTime();
        const end = interview.end_time.getTime();

        const selectedIds = Array.isArray(
          application.availability_slot_ids
        )
          ? application.availability_slot_ids
          : [];

        const applicantAvailable = slots.some(
          (slot) =>
            selectedIds.includes(slot.id) &&
            slot.start_time.getTime() <= start &&
            end <= slot.end_time.getTime()
        );

        const interviewerQualified = assignments.some(
          (assignment) =>
            assignment.interviewer_id === interview.interviewer_id &&
            assignment.position_id === application.position_id
        );

        const interviewerAvailable = availability.some(
          (interval) =>
            interval.interviewer_id === interview.interviewer_id &&
            interval.start_time.getTime() <= start &&
            end <= interval.end_time.getTime()
        );

        if (
          !Number.isFinite(windowStart) ||
          !Number.isFinite(windowEnd) ||
          start < windowStart ||
          end > windowEnd ||
          end - start !== schedule.slot_duration * 60_000 ||
          !applicantAvailable ||
          !interviewerQualified ||
          !interviewerAvailable ||
          !roomIds.has(interview.room_id)
        ) {
          unassigned.add(code);
        }
      }

      // Không chỉ tin vào status trong DB: kiểm tra xung đột thực tế.
      for (let index = 0; index < interviews.length; index += 1) {
        const first = interviews[index];
        if (!first.start_time || !first.end_time) continue;

        for (let next = index + 1; next < interviews.length; next += 1) {
          const second = interviews[next];
          if (!second.start_time || !second.end_time) continue;

          const overlap =
            first.start_time < second.end_time &&
            second.start_time < first.end_time;

          const sameResource =
            first.applicant_id === second.applicant_id ||
            first.interviewer_id === second.interviewer_id ||
            first.room_id === second.room_id;

          if (overlap && sameResource) {
            conflicts.add(applicationCode(first.application_id));
            conflicts.add(applicationCode(second.application_id));
          }
        }
      }

      for (const interview of interviews) {
        if (!interview.start_time || !interview.end_time) continue;
        const reservation = otherReservations.find((other) =>
          interview.start_time < other.end_time &&
          other.start_time < interview.end_time &&
          (interview.interviewer_id === other.interviewer_id ||
            interview.room_id === other.room_id)
        );
        if (reservation) conflicts.add(applicationCode(interview.application_id));
      }

      // Không cho một application chưa SHORTLISTED lọt vào lịch.
      for (const interview of interviews) {
        if (interview.application_status !== 'SHORTLISTED') {
          conflicts.add(applicationCode(interview.application_id));
        }
      }

      const campaignClosed = campaign.status === 'CLOSED';
      const scheduleDraft = schedule?.status === 'DRAFT';

      if (
        !campaignClosed ||
        !scheduleDraft ||
        !dateMatches ||
        unreviewedApplications.length > 0 ||
        conflicts.size > 0 ||
        unassigned.size > 0
      ) {
        const error = httpError(
          409,
          'CONFIRMATION_NOT_ALLOWED',
          'Campaign cannot be confirmed while blockers remain.'
        );

        error.details = {
          campaignId,
          campaignClosed,
          dateMatches,
          unreviewedApplications: unreviewedApplications.sort(),
          conflicts: [...conflicts].sort(),
          unassigned: [...unassigned].sort(),
        };

        throw error;
      }
    }
  );

  return { id: campaignId, status: 'CONFIRMED' };
}

export async function resolveScheduleConflict(campaignId, entryId) {
  const before = await getSchedule(campaignId);
  const entry = before.entries.find((item) => item.id === entryId);

  if (!entry) {
    throw httpError(404, 'ENTRY_NOT_FOUND', 'Interview entry not found');
  }

  if (before.status === 'CONFIRMED') {
    throw httpError(
      409,
      'SCHEDULE_ALREADY_CONFIRMED',
      'Confirmed schedule cannot be edited'
    );
  }

  const affectedIds = new Set([entryId, ...entry.conflictWith]);

  // Gọi lại sau khi xung đột đã được xử lý: trả trạng thái hiện tại.
  if (entry.status !== 'CONFLICT' && entry.conflictWith.length === 0) {
    return {
      updatedEntries: [entry],
      summary: before.summary,
    };
  }

  if (!entry.interviewer || !entry.room) {
    throw httpError(
      409,
      'NO_AVAILABLE_SLOT',
      'Entry needs an interviewer and room before resolving'
    );
  }

  const durationMs = before.slotDuration * 60_000;
  const firstMs = Date.parse(`${before.date}T${before.startTime}:00+07:00`);
  const lastMs = Date.parse(`${before.date}T${before.endTime}:00+07:00`);

  for (
    let startMs = firstMs;
    startMs + durationMs <= lastMs;
    startMs += durationMs
  ) {
    try {
      const after = await editScheduleEntry(
        campaignId,
        entryId,
        {
          startTime: new Date(startMs).toISOString(),
          endTime: new Date(startMs + durationMs).toISOString(),
          interviewerId: entry.interviewer.id,
          roomId: entry.room.id,
        },
        null,
        { rejectConflicts: true }
      );

      return {
        updatedEntries: after.entries.filter(
          (item) => affectedIds.has(item.id)
        ),
        summary: after.summary,
      };
    } catch (error) {
      if (
        error.code === 'NO_AVAILABLE_SLOT' ||
        error.code === 'SCHEDULE_CONFLICT'
      ) {
        continue;
      }

      throw error;
    }
  }

  throw httpError(
    409,
    'NO_AVAILABLE_SLOT',
    'No conflict-free slot is available for this entry'
  );
}
export async function markInterviewCompleted(campaignId, entryId, user) {
  await completeInterviewEntry(
    campaignId,
    entryId,
    ({ campaign, schedule, entry }) => {
      if (!campaign) {
        throw httpError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
      }

      if (!entry) {
        throw httpError(404, 'ENTRY_NOT_FOUND', 'Interview entry not found');
      }

      const allowed =
        user.role === 'EXECUTIVE' ||
        (
          user.role === 'INTERVIEWER' &&
          user.id === entry.interviewer_id
        );

      if (!allowed) {
        throw httpError(
          403,
          'FORBIDDEN',
          'You are not assigned to this interview'
        );
      }

      if (
        schedule?.status !== 'CONFIRMED' ||
        !['CONFIRMED', 'COMPLETED'].includes(campaign.status)
      ) {
        throw httpError(
          409,
          'SCHEDULE_NOT_CONFIRMED',
          'Schedule is not confirmed'
        );
      }

      if (entry.status === 'COMPLETED') {
        throw httpError(
          409,
          'INTERVIEW_ALREADY_COMPLETED',
          'Interview is already completed'
        );
      }

      if (entry.status !== 'CONFIRMED') {
        throw httpError(
          409,
          'SCHEDULE_NOT_CONFIRMED',
          'Interview is not confirmed'
        );
      }

      if (Date.now() < entry.end_time.getTime()) {
        throw httpError(
          409,
          'INTERVIEW_NOT_STARTED',
          'Interview has not reached its scheduled end time'
        );
      }
    }
  );

  const schedule = await getSchedule(campaignId);
  return schedule.entries.find((entry) => entry.id === entryId);
}

export async function completeCampaign(campaignId) {
  await completeCampaignIfReady(
    campaignId,
    ({ campaign, schedule, interviews, shortlisted }) => {
      if (!campaign) {
        throw httpError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found');
      }

      if (campaign.status !== 'CONFIRMED') {
        throw httpError(
          409,
          'CAMPAIGN_NOT_CONFIRMED',
          'Only a confirmed campaign can be completed'
        );
      }

      const notCompleted = interviews
        .filter((entry) => entry.status !== 'COMPLETED')
        .map((entry) => applicationCode(entry.application_id));

      const missingInterviews = shortlisted
        .filter((row) => !row.interview_id)
        .map((row) => applicationCode(row.application_id));

      const missingAssessments = shortlisted
        .filter((row) => !row.assessment_id)
        .map((row) => applicationCode(row.application_id));

      const missingResults = shortlisted
        .filter((row) => !row.result_status)
        .map((row) => applicationCode(row.application_id));

      const unpublishedResults = shortlisted
        .filter((row) => row.result_status && !row.published)
        .map((row) => applicationCode(row.application_id));

      if (
        schedule?.status !== 'CONFIRMED' ||
        notCompleted.length ||
        missingInterviews.length ||
        missingAssessments.length ||
        missingResults.length ||
        unpublishedResults.length
      ) {
        const error = httpError(
          409,
          'CAMPAIGN_COMPLETION_NOT_ALLOWED',
          'Campaign still has unfinished interviews or results'
        );

        error.details = {
          campaignId,
          notCompleted,
          missingInterviews,
          missingAssessments,
          missingResults,
          unpublishedResults,
        };

        throw error;
      }
    }
  );

  return { id: campaignId, status: 'COMPLETED' };
}
