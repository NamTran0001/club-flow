import { Router } from 'express';
import { authenticateToken } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { ROLES } from '../constants/roles.js';
import { getRooms } from '../controllers/room.controller.js';

const router = Router();

router.get('/', authenticateToken, authorizeRoles(ROLES.EXECUTIVE), getRooms);

export default router;