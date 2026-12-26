import { apiRequest } from "./client.js";
const id = encodeURIComponent;
const base = (campaignId) => `/campaigns/${id(campaignId)}/schedule`;
export const getSchedule = (campaignId) => apiRequest(base(campaignId));
export const getRooms = () => apiRequest("/rooms");
export const generateSchedule = (campaignId, body) =>
  apiRequest(`${base(campaignId)}/generate`, { method: "POST", body });
export const editEntry = (campaignId, entryId, body) =>
  apiRequest(`${base(campaignId)}/entries/${id(entryId)}`, {
    method: "PATCH",
    body,
  });
export const resolveEntry = (campaignId, entryId) =>
  apiRequest(`${base(campaignId)}/entries/${id(entryId)}/resolve`, {
    method: "POST",
  });
export const assignEntry = (campaignId, body) =>
  apiRequest(`${base(campaignId)}/entries`, { method: "POST", body });
export const saveSchedule = (campaignId) =>
  apiRequest(base(campaignId), { method: "PUT", body: {} });
export const confirmCampaign = (campaignId) =>
  apiRequest(`/campaigns/${id(campaignId)}/confirm`, {
    method: "POST",
    body: { confirm: true },
  });
export const completeEntry = (campaignId, entryId) =>
  apiRequest(`${base(campaignId)}/entries/${id(entryId)}/complete`, {
    method: "POST",
  });
