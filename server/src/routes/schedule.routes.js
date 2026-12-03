import { Router } from 'express';
import { authenticateToken } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { ROLES } from '../constants/roles.js';
import {
  readSchedule,
  generateScheduleDraft,
  patchScheduleEntry,
  createScheduleEntry,
  saveScheduleDraft,
  downloadScheduleCsv,
  confirmCampaignScheduleRequest,
  resolveScheduleEntry,
  completeScheduleEntry,
  completeCampaignRequest,
} from '../controllers/schedule.controller.js';

const router = Router();

router.get(
  '/:campaignId/schedule',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE),
  readSchedule
);

router.post(
  '/:campaignId/schedule/generate',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE),
  generateScheduleDraft
);

router.patch(
  '/:campaignId/schedule/entries/:entryId',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE),
  patchScheduleEntry
);

router.post(
  '/:campaignId/schedule/entries',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE),
  createScheduleEntry
);

router.put(
  '/:campaignId/schedule',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE),
  saveScheduleDraft
);

router.get(
  '/:campaignId/schedule/export',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE),
  downloadScheduleCsv
);

router.post(
  '/:campaignId/confirm',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE),
  confirmCampaignScheduleRequest
);

router.post(
  '/:campaignId/schedule/entries/:entryId/resolve',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE),
  resolveScheduleEntry
);
router.post(
  '/:campaignId/schedule/entries/:entryId/complete',
  authenticateToken,
  authorizeRoles(ROLES.INTERVIEWER, ROLES.EXECUTIVE),
  completeScheduleEntry
);
router.post(
  '/:campaignId/complete',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE),
  completeCampaignRequest
);
export default router;