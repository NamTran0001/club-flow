import { apiRequest } from "./client.js";
const id = encodeURIComponent;
export const getApplicationsPage = (page) =>
  apiRequest(`/applications?page=${page}&limit=100`);
export const getResult = (applicationId) =>
  apiRequest(`/applications/${id(applicationId)}/result`);
export const putResult = (applicationId, status) =>
  apiRequest(`/applications/${id(applicationId)}/result`, {
    method: "PUT",
    body: { status },
  });
export const publishResult = (applicationId) =>
  apiRequest(`/applications/${id(applicationId)}/result/publish`, {
    method: "POST",
  });
export const completeCampaign = (campaignId) =>
  apiRequest(`/campaigns/${id(campaignId)}/complete`, { method: "POST" });
