import {
  getSchedule,
  generateSchedule,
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