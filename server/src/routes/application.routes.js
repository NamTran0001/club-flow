import { Router } from 'express';
import { authenticateToken } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { upload } from '../middleware/upload.middleware.js';
import { ROLES } from '../constants/roles.js';
import * as applicationController from '../controllers/application.controller.js';

const router = Router();
const requireExec = [authenticateToken, authorizeRoles(ROLES.EXECUTIVE)];

// C5 - Submit an application (Applicant only, multipart/form-data).
router.post(
  '/',
  authenticateToken,
  authorizeRoles(ROLES.APPLICANT),
  upload.single('cv'),
  applicationController.submitApplication
);

// Static routes MUST come before /:applicationId
router.get(
  '/me',
  authenticateToken,
  authorizeRoles(ROLES.APPLICANT),
  applicationController.listMyApplications
);

router.get('/statistics', ...requireExec, applicationController.getStatistics);
router.get('/export', ...requireExec, applicationController.exportApplications);
router.get('/', ...requireExec, applicationController.listApplications);

// Dynamic :applicationId routes
router.patch('/:applicationId/screening', ...requireExec, applicationController.updateScreening);

router.get(
  '/:applicationId/cv',
  authenticateToken,
  applicationController.downloadCv
);

router.get(
  '/:applicationId',
  authenticateToken,
  applicationController.getApplication
);

export default router;