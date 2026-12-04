import { Router } from 'express';
import { authenticateToken } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { ROLES } from '../constants/roles.js';
import {
  listInterviewers,
  putPositions,
  putAvailability,
  readMyAssignments,
  readAvailability,
  readInterviewer,
  readMyInterviews,
} from '../controllers/interviewer.controller.js';

const router = Router();

router.get(
  '/',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE),
  listInterviewers
);

router.put(
  '/:interviewerId/positions',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE),
  putPositions
);

router.put(
  '/:interviewerId/availability',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE),
  putAvailability
);

// Put /me routes before routes containing :interviewerId.
router.get(
  '/me/assignments',
  authenticateToken,
  authorizeRoles(ROLES.INTERVIEWER),
  readMyAssignments
);

router.get(
  '/:interviewerId/availability',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE, ROLES.INTERVIEWER),
  readAvailability
);

router.get(
  '/:interviewerId',
  authenticateToken,
  authorizeRoles(ROLES.EXECUTIVE, ROLES.INTERVIEWER),
  readInterviewer
);
router.get(
  '/me/interviews',
  authenticateToken,
  authorizeRoles(ROLES.INTERVIEWER),
  readMyInterviews
);

export default router;