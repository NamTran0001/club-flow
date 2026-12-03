import {
  getMyNotifications,
  setNotificationRead,
} from '../services/notification.service.js';

export async function listMyNotifications(req, res, next) {
  try {
    const data = await getMyNotifications(req.user.id);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function patchMyNotification(req, res, next) {
  try {
    const data = await setNotificationRead(
      req.params.notificationId,
      req.user.id,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: 'Notification updated',
      data,
    });
  } catch (error) {
    next(error);
  }
}