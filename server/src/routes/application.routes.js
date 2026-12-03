// Application routes (C5 submission, C6 tracking).
//
// Route declaration order (docs/api/applications.md §38): static routes are
// registered before dynamic :applicationId routes so that `me`, `statistics`
// and `export` are not captured by the dynamic segment.
import { Router } from 'express';
import { authenticateToken } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { upload } from '../middleware/upload.middleware.js';
import { ROLES } from '../constants/roles.js';
import * as applicationController from '../controllers/application.controller.js';

const router = Router();

// C5 - Submit an application (Applicant only, multipart/form-data).
router.post(
  '/',
  authenticateToken,
  authorizeRoles(ROLES.APPLICANT),
  upload.single('cv'),
  applicationController.submitApplication
);

// C6 - List the authenticated Applicant's applications.
router.get(
  '/me',
  authenticateToken,
  authorizeRoles(ROLES.APPLICANT),
  applicationController.listMyApplications
);

// C6 - Download a CV (Applicant own / Executive / Interviewer assigned).
router.get(
  '/:applicationId/cv',
  authenticateToken,
  applicationController.downloadCv
);

// C6 - Read one application (Applicant own / Executive / Interviewer assigned).
router.get(
  '/:applicationId',
  authenticateToken,
  applicationController.getApplication
);

export default router;
