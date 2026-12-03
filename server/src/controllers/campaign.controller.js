// Campaign controller (C1 - public campaigns).
import * as campaignService from '../services/campaign.service.js';

export async function listCampaigns(req, res, next) {
  try {
    const viewerRole = req.user ? req.user.role : null;
    const page = Math.max(1, Number.parseInt(req.query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit || '10', 10)));
    const result = await campaignService.getPublicCampaigns({
      viewerRole,
      status: req.query.status,
      page,
      limit,
    });
    return res.status(200).json({
      success: true,
      data: result.items,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
}

export async function getCampaign(req, res, next) {
  try {
    const viewerRole = req.user ? req.user.role : null;
    const campaign = await campaignService.getCampaignDetail(req.params.campaignId, viewerRole);
    if (!campaign) {
      return res.status(404).json({
        success: false,
        message: 'Campaign not found',
        error: { code: 'CAMPAIGN_NOT_FOUND' },
      });
    }
    return res.status(200).json({ success: true, data: campaign });
  } catch (error) {
    next(error);
  }
}
