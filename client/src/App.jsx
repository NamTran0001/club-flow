import { Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./auth/ProtectedRoute.jsx";
import { ROLES } from "./auth/roles.js";
import { SignInPage } from "./pages/SignInPage.jsx";
import { SignOutPage } from "./pages/SignOutPage.jsx";
import { NotFoundPage } from "./pages/SessionPages.jsx";
import { ApplicationSubmissionPage } from "./pages/ApplicationSubmissionPage.jsx";
import { MyApplicationsPage } from "./pages/MyApplicationsPage.jsx";
import { PublicCampaignsPage } from "./pages/PublicCampaignsPage.jsx";
import { CampaignDetailsPage } from "./pages/CampaignDetailsPage.jsx";
import { ExecutiveSchedulePage } from "./pages/ExecutiveSchedulePage.jsx";
import { ExecutiveResultsPage } from "./pages/ExecutiveResultsPage.jsx";
import { InterviewerInterviewsPage } from "./pages/InterviewerInterviewsPage.jsx";
import { ExecCampaignPage } from "./pages/ExecCampaignPage.jsx";
import { ExecInterviewSetupPage } from "./pages/ExecInterviewSetupPage.jsx";
import { ExecApplicationsPage } from "./pages/ExecApplicationsPage.jsx";
import { ApplicationDetailPage } from "./pages/ApplicationDetailPage.jsx";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<PublicCampaignsPage />} />
      <Route path="/campaigns/:campaignId" element={<CampaignDetailsPage />} />
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/sign-out" element={<SignOutPage />} />

      <Route element={<ProtectedRoute roles={[ROLES.APPLICANT]} />}>
        <Route
          path="/apply/:campaignId/:positionId"
          element={<ApplicationSubmissionPage />}
        />
        <Route path="/my-applications" element={<MyApplicationsPage />} />
        <Route
          path="/my-applications/:applicationId"
          element={<ApplicationDetailPage />}
        />
      </Route>

      <Route element={<ProtectedRoute roles={[ROLES.EXECUTIVE]} />}>
        <Route
          path="/exec/schedule/:campaignId"
          element={<ExecutiveSchedulePage />}
        />
        <Route path="/exec/results" element={<ExecutiveResultsPage />} />
        <Route path="/exec/campaigns/new" element={<ExecCampaignPage />} />
        <Route
          path="/exec/campaigns/:campaignId/edit"
          element={<ExecCampaignPage />}
        />
        <Route
          path="/exec/campaigns/:campaignId/interviewers"
          element={<ExecInterviewSetupPage />}
        />
        <Route path="/exec/applications" element={<ExecApplicationsPage />} />
      </Route>

      <Route element={<ProtectedRoute roles={[ROLES.INTERVIEWER]} />}>
        <Route
          path="/interviewer/interviews"
          element={<InterviewerInterviewsPage />}
        />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
