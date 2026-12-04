import {
  getFinalResult,
  setFinalResult,
  publishFinalResult,
} from '../services/result.service.js';

export async function readFinalResult(req, res, next) {
  try {
    const data = await getFinalResult(
      req.params.applicationId,
      req.user
    );

    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function putFinalResult(req, res, next) {
  try {
    const data = await setFinalResult(
      req.params.applicationId,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: 'Final result recorded',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function publishResult(req, res, next) {
  try {
    const result = await publishFinalResult(
      req.params.applicationId
    );

    return res.status(200).json({
      success: true,
      message: result.alreadyPublished
        ? 'Result already published'
        : 'Result published',
      data: result.data,
    });
  } catch (error) {
    next(error);
  }
}