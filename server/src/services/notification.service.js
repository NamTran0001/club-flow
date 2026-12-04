import {
  listNotificationRowsForApplicant,
  markNotificationRead,
} from '../repositories/notification.repository.js';

function fail(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  throw error;
}

function toNotification(row) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    message: row.message,
    applicationId: row.application_id,
    createdAt: row.created_at.toISOString(),
    read: row.is_read,
  };
}

export async function getMyNotifications(applicantId) {
  const rows = await listNotificationRowsForApplicant(applicantId);
  return rows.map(toNotification);
}

export async function setNotificationRead(
  notificationId,
  applicantId,
  body
) {
  if (body?.read !== true) {
    fail(400, 'VALIDATION_ERROR', 'read must be true');
  }

  const row = await markNotificationRead(
    notificationId,
    (notification) => {
      if (!notification) {
        fail(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
      }

      if (notification.owner_id !== applicantId) {
        fail(403, 'FORBIDDEN', 'Notification belongs to another Applicant');
      }
    }
  );

  return toNotification(row);
}