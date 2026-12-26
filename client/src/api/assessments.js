import { apiRequest } from "./client.js";
const id = encodeURIComponent;
export const getMyInterviews = (page = 1) =>
  apiRequest(`/interviewers/me/interviews?page=${page}&limit=100`);
export const getAssessment = (interviewId) =>
  apiRequest(`/interviews/${id(interviewId)}/assessment`);
export const putAssessment = (interviewId, body) =>
  apiRequest(`/interviews/${id(interviewId)}/assessment`, {
    method: "PUT",
    body,
  });
