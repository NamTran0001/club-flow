// Campaign controller (C1 public + C3/C4 executive management).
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

export async function createCampaign(req, res, next) {
  try {
    const data = await campaignService.createCampaign(req.body || {});
    return res.status(201).json({
      success: true,
      message: 'Campaign created successfully',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function updateCampaign(req, res, next) {
  try {
    const data = await campaignService.updateCampaign(req.params.campaignId, req.body || {});
    return res.status(200).json({
      success: true,
      message: 'Campaign updated successfully',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function openCampaign(req, res, next) {
  try {
    const data = await campaignService.openCampaign(req.params.campaignId);
    return res.status(200).json({
      success: true,
      message: 'Campaign opened successfully',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function closeCampaign(req, res, next) {
  try {
    const data = await campaignService.closeCampaign(req.params.campaignId);
    return res.status(200).json({
      success: true,
      message: 'Campaign closed successfully',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function addPosition(req, res, next) {
  try {
    const data = await campaignService.addPosition(req.params.campaignId, req.body || {});
    return res.status(201).json({
      success: true,
      message: 'Position created successfully',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function updatePosition(req, res, next) {
  try {
    const data = await campaignService.updatePosition(
      req.params.campaignId,
      req.params.positionId,
      req.body || {}
    );
    return res.status(200).json({
      success: true,
      message: 'Position updated successfully',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function deletePosition(req, res, next) {
  try {
    await campaignService.removePosition(req.params.campaignId, req.params.positionId);
    return res.status(200).json({
      success: true,
      message: 'Position deleted successfully',
    });
  } catch (error) {
    next(error);
  }
}

export async function listSlots(req, res, next) {
  try {
    const viewerRole = req.user ? req.user.role : null;
    const data = await campaignService.listCampaignSlots(req.params.campaignId, viewerRole);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
}

export async function createSlots(req, res, next) {
  try {
    const data = await campaignService.createCampaignSlots(req.params.campaignId, req.body || {});
    return res.status(201).json({
      success: true,
      message: 'Interview slots created successfully',
      data,
    });
  } catch (error) {
    next(error);
  }
}

export async function deleteSlot(req, res, next) {
  try {
    await campaignService.deleteCampaignSlot(req.params.campaignId, req.params.slotId);
    return res.status(200).json({
      success: true,
      message: 'Interview slot deleted successfully',
    });
  } catch (error) {
    next(error);
  }
}