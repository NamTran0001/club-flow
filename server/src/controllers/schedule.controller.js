import {
  getSchedule,
  generateSchedule,
  editScheduleEntry,
  assignScheduleEntry,
  saveSchedule,
  exportScheduleCsv,
  confirmSchedule,
  resolveScheduleConflict,
  markInterviewCompleted,
  completeCampaign,
} from '../services/schedule.service.js';

export async function readSchedule(req, res, next) {
  try {
    const data = await getSchedule(req.params.campaignId);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function generateScheduleDraft(req, res, next) {
  try {
    const data = await generateSchedule(
      req.params.campaignId,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: 'Draft schedule generated',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function patchScheduleEntry(req, res, next) {
  try {
    const data = await editScheduleEntry(
      req.params.campaignId,
      req.params.entryId,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: 'Schedule entry updated',
      data,
    });
  } catch (error) {
    next(error);
  }
}
export async function createScheduleEntry(req, res, next) {
  try {
    const data = await assignScheduleEntry(
      req.params.campaignId,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: 'Interview entry assigned',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function saveScheduleDraft(req, res, next) {
  try {
    const data = await saveSchedule(req.params.campaignId);
    return res.status(200).json({
      success: true,
      message: 'Schedule saved',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function downloadScheduleCsv(req, res, next) {
  try {
    const csv = await exportScheduleCsv(req.params.campaignId);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="interview-schedule.csv"'
    );

    return res.status(200).send(csv);
  } catch (error) {
    next(error);
  }
}

export async function confirmCampaignScheduleRequest(req, res, next) {
  try {
    const data = await confirmSchedule(req.params.campaignId);

    return res.status(200).json({
      success: true,
      message: 'Campaign schedule confirmed',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function resolveScheduleEntry(req, res, next) {
  try {
    const data = await resolveScheduleConflict(
      req.params.campaignId,
      req.params.entryId
    );

    return res.status(200).json({
      success: true,
      message: 'Conflict resolved',
      data,
    });
  } catch (error) {
    next(error);
  }
}
export async function completeScheduleEntry(req, res, next) {
  try {
    const data = await markInterviewCompleted(
      req.params.campaignId,
      req.params.entryId,
      req.user
    );

    return res.status(200).json({
      success: true,
      message: 'Interview marked as completed',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function completeCampaignRequest(req, res, next) {
  try {
    const data = await completeCampaign(req.params.campaignId);

    return res.status(200).json({
      success: true,
      message: 'Campaign marked as completed',
      data,
    });
  } catch (error) {
    next(error);
  }
}