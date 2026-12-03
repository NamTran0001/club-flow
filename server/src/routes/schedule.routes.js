import { Router } from 'express';
import { authenticateToken } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { ROLES } from '../constants/roles.js';
import {
  readSchedule,
  generateScheduleDraft,
  patchScheduleEntry,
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

export default router;