import { Router } from 'express';
import { authenticateToken } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { ROLES } from '../constants/roles.js';
import {
  readAssessment,
  putAssessment,
} from '../controllers/assessment.controller.js';

const router = Router();

router.get(
  '/:interviewId/assessment',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE, ROLES.INTERVIEWER),
  readAssessment
);

router.put(
  '/:interviewId/assessment',
  authenticateToken,
  authorizeRoles(ROLES.INTERVIEWER),
  putAssessment
);

export default router;