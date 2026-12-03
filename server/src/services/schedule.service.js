import { findCampaignById } from '../repositories/campaign.repository.js';
import {
  findScheduleByCampaign,
  listScheduleEntryRows,
  replaceDraftSchedule,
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
      const booked = [];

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