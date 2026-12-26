import { apiRequest } from "./client.js";
export const getNotifications = (signal) =>
  apiRequest("/notifications", { signal });
export const markNotificationRead = (notificationId) =>
  apiRequest(`/notifications/${encodeURIComponent(notificationId)}`, {
    method: "PATCH",
    body: { read: true },
  });
