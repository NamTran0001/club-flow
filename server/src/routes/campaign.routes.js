// Campaign routes (C1 - public campaigns).
import { Router } from 'express';
import { optionalAuth } from '../middleware/optionalAuth.middleware.js';
import * as campaignController from '../controllers/campaign.controller.js';

const router = Router();

router.get('/', optionalAuth, campaignController.listCampaigns);
router.get('/:campaignId', optionalAuth, campaignController.getCampaign);

export default router;
