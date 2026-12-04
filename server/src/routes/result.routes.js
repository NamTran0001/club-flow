import { Router } from 'express';
import { authenticateToken } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { ROLES } from '../constants/roles.js';
import {
  readFinalResult,
  putFinalResult,
  publishResult,
} from '../controllers/result.controller.js';

const router = Router();

router.get(
  '/:applicationId/result',
  authenticateToken,
  authorizeRoles(ROLES.APPLICANT, ROLES.EXECUTIVE),
  readFinalResult
);

router.put(
  '/:applicationId/result',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE),
  putFinalResult
);
router.post(
  '/:applicationId/result/publish',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE),
  publishResult
);
export default router;