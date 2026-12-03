// Campaign service (C1 - public campaigns). Business rules for campaign
// visibility and publication come from the brief and docs/api/campaigns.md.
import {
  findCampaignById,
  listCampaigns,
  findPositionsByCampaign,
} from '../repositories/campaign.repository.js';

const PUBLIC_STATUSES = ['OPEN', 'CONFIRMED'];

function isPubliclyVisible(status, viewerRole) {
  if (viewerRole === 'EXECUTIVE') return true;
  return PUBLIC_STATUSES.includes(status);
}

export function mapCampaignRow(row, positions) {
  return {
    id: row.id,
    name: row.name,
    clubName: row.club_name,
    description: row.description,
    applicationStartDate: row.application_start_date,
    applicationEndDate: row.application_end_date,
    interviewDate: row.interview_date,
    instructions: row.instructions,
    status: row.status,
    positions: (positions || []).map((p) => ({
      id: p.id,
      campaignId: p.campaign_id,
      department: p.department,
      name: p.name,
      quota: p.quota,
      description: p.description,
      requirements: p.requirements,
    })),
  };
}

/**
 * List campaigns. Executives see every campaign; visitors see only publicly
 * visible (OPEN / CONFIRMED) campaigns. The status query is applied within the
 * visibility rule.
 */
export async function getPublicCampaigns({ viewerRole, status, page, limit }) {
  const publicOnly = viewerRole !== 'EXECUTIVE';
  const { items, totalItems } = await listCampaigns({
    status,
    page,
    limit,
    publicOnly,
  });

  // Attach each campaign's positions so the public list shape includes them.
  const itemsWithPositions = await Promise.all(
    items.map(async (c) => {
      const positions = await findPositionsByCampaign(c.id);
      return mapCampaignRow(c, positions);
    }),
  );

  return {
    items: itemsWithPositions,
    pagination: {
      page,
      limit,
      totalItems,
      totalPages: Math.ceil(totalItems / limit) || 0,
    },
  };
}

/**
 * Read one campaign. Public for OPEN / CONFIRMED; Executives may read any
 * status; others receive 403 for non-public campaigns.
 */
export async function getCampaignDetail(id, viewerRole) {
  const campaign = await findCampaignById(id);
  if (!campaign) return null; // controller maps to 404

  if (!isPubliclyVisible(campaign.status, viewerRole)) {
    const error = new Error('You cannot access this campaign');
    error.status = 403;
    error.code = 'FORBIDDEN';
    throw error;
  }

  const positions = await findPositionsByCampaign(id);
  return mapCampaignRow(campaign, positions);
}
