// Campaign routes (C1 public + C3/C4 executive management).
import { Router } from 'express';
import { optionalAuth } from '../middleware/optionalAuth.middleware.js';
import { authenticateToken } from '../middleware/auth.middleware.js';
import { authorizeRoles } from '../middleware/role.middleware.js';
import { ROLES } from '../constants/roles.js';
import * as campaignController from '../controllers/campaign.controller.js';

const router = Router();
const requireExec = [authenticateToken, authorizeRoles(ROLES.EXECUTIVE)];

// Public / optional-auth reads
router.get('/', optionalAuth, campaignController.listCampaigns);
router.get('/:campaignId', optionalAuth, campaignController.getCampaign);
router.get('/:campaignId/slots', optionalAuth, campaignController.listSlots);

// Executive campaign management (C3, R1, R7)
router.post('/', ...requireExec, campaignController.createCampaign);
router.patch('/:campaignId', ...requireExec, campaignController.updateCampaign);
router.post('/:campaignId/open', ...requireExec, campaignController.openCampaign);
router.post('/:campaignId/close', ...requireExec, campaignController.closeCampaign);

// Executive position management
router.post('/:campaignId/positions', ...requireExec, campaignController.addPosition);
router.patch('/:campaignId/positions/:positionId', ...requireExec, campaignController.updatePosition);
router.delete('/:campaignId/positions/:positionId', ...requireExec, campaignController.deletePosition);

// Executive interview slot management
router.post('/:campaignId/slots', ...requireExec, campaignController.createSlots);
router.delete('/:campaignId/slots/:slotId', ...requireExec, campaignController.deleteSlot);

export default router;