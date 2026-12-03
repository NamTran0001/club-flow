import {
  getAssessment,
  saveAssessment,
} from '../services/assessment.service.js';

export async function readAssessment(req, res, next) {
  try {
    const data = await getAssessment(req.params.interviewId, req.user);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function putAssessment(req, res, next) {
  try {
    const result = await saveAssessment(
      req.params.interviewId,
      req.user,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: result.replaced
        ? 'Assessment replaced successfully'
        : 'Assessment saved',
      data: result.data,
    });
  } catch (error) {
    next(error);
  }
}