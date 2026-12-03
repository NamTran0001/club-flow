import { Router } from 'express';
import { authenticateToken } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { ROLES } from '../constants/roles.js';
import {
  listMyNotifications,
  patchMyNotification,
} from '../controllers/notification.controller.js';

const router = Router();

router.get(
  '/',
  authenticateToken,
  authorizeRoles(ROLES.APPLICANT),
  listMyNotifications
);

router.patch(
  '/:notificationId',
  authenticateToken,
  authorizeRoles(ROLES.APPLICANT),
  patchMyNotification
);

export default router;