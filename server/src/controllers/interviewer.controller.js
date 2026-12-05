import {
  getInterviewers,
  setPositions,
  setAvailability,
  getInterviewerProfile,
  getMyAssignments,
  getInterviewerAvailability,
  getMyInterviews,
} from '../services/interviewer.service.js';

export async function listInterviewers(req, res, next) {
  try {
    const page = Number.parseInt(req.query.page ?? '1', 10);
    const limit = Number.parseInt(req.query.limit ?? '10', 10);

    if (
      !Number.isInteger(page) || page < 1 ||
      !Number.isInteger(limit) || limit < 1 || limit > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pagination',
        error: { code: 'VALIDATION_ERROR' },
      });
    }

    const result = await getInterviewers({
      campaignId: req.query.campaignId,
      positionId: req.query.positionId,
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

export async function putPositions(req, res, next) {
  try {
    const data = await setPositions(req.params.interviewerId, req.body);
    res.status(200).json({
      success: true,
      message: 'Interviewer position assignments updated',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function putAvailability(req, res, next) {
  try {
    const data = await setAvailability(req.params.interviewerId, req.body);
    res.status(200).json({
      success: true,
      message: 'Interviewer availability updated successfully',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function readInterviewer(req, res, next) {
  try {
    const { interviewerId } = req.params;

    if (
      req.user.role === 'INTERVIEWER' &&
      req.user.id !== interviewerId
    ) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission for this interviewer',
        error: { code: 'FORBIDDEN' },
      });
    }

    const data = await getInterviewerProfile(interviewerId);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function readMyAssignments(req, res, next) {
  try {
    const data = await getMyAssignments(req.user.id);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function readAvailability(req, res, next) {
  try {
    const { interviewerId } = req.params;

    if (
      req.user.role === 'INTERVIEWER' &&
      req.user.id !== interviewerId
    ) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission for this interviewer',
        error: { code: 'FORBIDDEN' },
      });
    }

    const campaignId = req.query.campaignId;
    if (campaignId !== undefined && typeof campaignId !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'Invalid campaignId',
        error: { code: 'VALIDATION_ERROR' },
      });
    }

    const data = await getInterviewerAvailability(
      interviewerId,
      campaignId
    );
    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}
export async function readMyInterviews(req, res, next) {
  try {
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 10);

    if (
      !Number.isInteger(page) || page < 1 ||
      !Number.isInteger(limit) || limit < 1 || limit > 100
    ) {
      return res.status(400).json({
        success: false,
        message: 'Invalid pagination',
        error: { code: 'VALIDATION_ERROR' },
      });
    }

    const result = await getMyInterviews(req.user.id, page, limit);

    return res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}