import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import app from '../../src/app.js';
import { initDatabase, getPool, closeDatabase } from '../../src/config/database.js';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(HERE, '../..');

let server;
let baseUrl;
let execToken;
let studentToken;

async function api(method, urlPath, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text };
}

async function login(email, password) {
  const res = await api('POST', '/api/auth/login', {
    body: { email, password },
  });
  assert.equal(res.status, 200, `Login failed for ${email}: ${res.text}`);
  return res.json.data.accessToken;
}

describe('Executive — Campaign, Positions & Slots (C3, R1, R7, S4)', () => {
  before(async () => {
    // Ensure schema and deterministic seed exist (works on an empty DB).
    execFileSync(process.execPath, [path.join(SERVER_ROOT, 'scripts/migrate.js')], {
      cwd: SERVER_ROOT,
      env: { ...process.env },
      stdio: 'inherit',
    });
    execFileSync(process.execPath, [path.join(SERVER_ROOT, 'scripts/seed.js')], {
      cwd: SERVER_ROOT,
      env: { ...process.env },
      stdio: 'inherit',
    });

    initDatabase();
    server = await new Promise((resolve) => {
      const s = app.listen(0, () => resolve(s));
    });
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;

    execToken = await login('exec@clubflow.test', 'exec-demo');
    studentToken = await login('studenta@clubflow.test', 'studenta-demo');
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await closeDatabase();
  });

  it('S4 Applicant cannot create a campaign (403) while Executive can (201)', async () => {
    const payload = {
      name: 'Tuyển thành viên đợt 2 năm 2026',
      clubName: 'CLB Công nghệ thông tin',
      description: 'Tuyển bổ sung nhân sự cho học kỳ 2.',
      applicationStartDate: '2026-12-01T00:00:00+07:00',
      applicationEndDate: '2026-12-15T23:59:59+07:00',
      interviewDate: '2026-12-20',
      instructions: 'Nộp CV PDF tối đa 5 MB.',
      positions: [
        {
          name: 'Design & Media',
          department: 'Media & Communications',
          quota: 2,
          description: 'Thiết kế ấn phẩm truyền thông.',
          requirements: 'Biết Figma hoặc Canva.',
        },
      ],
    };

    const forbidden = await api('POST', '/api/campaigns', {
      token: studentToken,
      body: payload,
    });
    assert.equal(forbidden.status, 403);
    assert.equal(forbidden.json?.error?.code, 'FORBIDDEN');

    const created = await api('POST', '/api/campaigns', {
      token: execToken,
      body: payload,
    });
    assert.equal(created.status, 201);
    assert.equal(created.json?.success, true);
    assert.equal(created.json?.data?.status, 'DRAFT');
    assert.equal(created.json?.data?.positions?.length, 1);
  });

  it('R1 creating a campaign with invalid dates or missing name returns 400 with field details', async () => {
    const res = await api('POST', '/api/campaigns', {
      token: execToken,
      body: {
        name: '',
        clubName: 'CLB Công nghệ thông tin',
        applicationStartDate: '2026-12-15T00:00:00+07:00',
        applicationEndDate: '2026-12-01T23:59:59+07:00',
        interviewDate: '2026-12-20',
        positions: [{ name: 'Design', department: 'Media', quota: 2 }],
      },
    });
    assert.equal(res.status, 400);
    assert.equal(res.json?.error?.code, 'VALIDATION_ERROR');
    assert.ok(res.json?.error?.details?.name);
    assert.ok(res.json?.error?.details?.applicationEndDate);
  });

  it('R1 publishing an incomplete draft campaign (zero positions) returns 400 and stays DRAFT', async () => {
    // campaign_slots in seed is DRAFT with 0 positions
    const refused = await api('POST', '/api/campaigns/campaign_slots/open', {
      token: execToken,
    });
    assert.equal(refused.status, 400);
    assert.equal(refused.json?.error?.code, 'VALIDATION_ERROR');
    assert.ok(refused.json?.error?.details?.positions);

    const check = await api('GET', '/api/campaigns/campaign_slots', {
      token: execToken,
    });
    assert.equal(check.status, 200);
    assert.equal(check.json?.data?.status, 'DRAFT');
  });

  it('R1 adding a position and publishing a complete draft succeeds (200 OPEN)', async () => {
    const pos = await api('POST', '/api/campaigns/campaign_slots/positions', {
      token: execToken,
      body: {
        department: 'Ban Nội dung',
        name: 'Writer',
        quota: 2,
        description: 'Viết bài truyền thông.',
        requirements: 'Viết rõ ràng.',
      },
    });
    assert.equal(pos.status, 201);
    const positionId = pos.json?.data?.id;
    assert.ok(positionId);

    const updated = await api('PATCH', `/api/campaigns/campaign_slots/positions/${positionId}`, {
      token: execToken,
      body: { quota: 3 },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json?.data?.quota, 3);

    const opened = await api('POST', '/api/campaigns/campaign_slots/open', {
      token: execToken,
    });
    assert.equal(opened.status, 200);
    assert.equal(opened.json?.data?.status, 'OPEN');
  });

  it('Executive can list, create, detect overlap, and delete unused slots on a draft campaign', async () => {
    // Create a fresh draft campaign for slot testing
    const draft = await api('POST', '/api/campaigns', {
      token: execToken,
      body: {
        name: 'Draft for slots',
        clubName: 'CLB CNTT',
        applicationStartDate: '2026-12-01T00:00:00+07:00',
        applicationEndDate: '2026-12-10T23:59:59+07:00',
        interviewDate: '2026-12-20',
        positions: [{ name: 'Dev', department: 'Tech', quota: 2 }],
      },
    });
    assert.equal(draft.status, 201);
    const cid = draft.json.data.id;

    const created = await api('POST', `/api/campaigns/${cid}/slots`, {
      token: execToken,
      body: {
        slots: [
          { startTime: '2026-12-20T09:00:00+07:00', endTime: '2026-12-20T09:20:00+07:00' },
        ],
      },
    });
    assert.equal(created.status, 201);
    const slotId = created.json.data[0].id;

    // Overlapping slot must be refused with 409 SLOT_OVERLAP
    const overlap = await api('POST', `/api/campaigns/${cid}/slots`, {
      token: execToken,
      body: {
        slots: [
          { startTime: '2026-12-20T09:10:00+07:00', endTime: '2026-12-20T09:30:00+07:00' },
        ],
      },
    });
    assert.equal(overlap.status, 409);
    assert.equal(overlap.json?.error?.code, 'SLOT_OVERLAP');

    const del = await api('DELETE', `/api/campaigns/${cid}/slots/${slotId}`, {
      token: execToken,
    });
    assert.equal(del.status, 200);
  });

  it('R7 editing a CONFIRMED campaign is refused with 409 CAMPAIGN_LOCKED', async () => {
    // campaign_002 in seed is CONFIRMED
    const res = await api('PATCH', '/api/campaigns/campaign_002', {
      token: execToken,
      body: { name: 'Should not change' },
    });
    assert.equal(res.status, 409);
    assert.equal(res.json?.error?.code, 'CAMPAIGN_LOCKED');
  });

  it('Executive can close an OPEN campaign (200 CLOSED)', async () => {
    const res = await api('POST', '/api/campaigns/campaign_001/close', {
      token: execToken,
    });
    assert.equal(res.status, 200);
    assert.equal(res.json?.data?.status, 'CLOSED');
  });
    it('deletes interviewer assignments with a position that has no applications', async () => {
    const created = await api('POST', '/api/campaigns', {
      token: execToken,
      body: {
        name: 'Test deleting assigned position',
        clubName: 'ClubFlow',
        description: 'Integration test',
        applicationStartDate: '2026-12-01T00:00:00+07:00',
        applicationEndDate: '2026-12-15T23:59:59+07:00',
        interviewDate: '2026-12-20',
        instructions: 'Integration test',
        positions: [{
          name: 'Test position',
          department: 'Technical',
          quota: 1,
          description: 'Integration test',
          requirements: 'Integration test',
        }],
      },
    });

    assert.equal(created.status, 201, created.text);
    const campaignId = created.json.data.id;
    const positionId = created.json.data.positions[0].id;

    const assigned = await api(
      'PUT',
      '/api/interviewers/u-int-tech/positions',
      {
        token: execToken,
        body: { campaignId, positionIds: [positionId] },
      }
    );
    assert.equal(assigned.status, 200, assigned.text);

    const removed = await api(
      'DELETE',
      `/api/campaigns/${campaignId}/positions/${positionId}`,
      { token: execToken }
    );
    assert.equal(removed.status, 200, removed.text);

    const { rows } = await getPool().query(
      `SELECT COUNT(*)::int AS count
       FROM interviewer_positions
       WHERE position_id = $1`,
      [positionId]
    );
    assert.equal(rows[0].count, 0);
  });
    it('refuses to delete a position that has applications without exposing SQL', async () => {
    const removed = await api(
      'DELETE',
      '/api/campaigns/campaign_001/positions/position_001',
      { token: execToken }
    );

    assert.equal(removed.status, 409, removed.text);
    assert.equal(removed.json.error.code, 'POSITION_HAS_APPLICATIONS');
    assert.doesNotMatch(
      removed.text,
      /foreign.key|violates|interviewer_positions|SQLSTATE/i
    );
  });

  it('Newly created campaign appears in the Executive campaign list', async () => {
    const created = await api('POST', '/api/campaigns', {
      token: execToken,
      body: {
        name: 'Campaign list visibility test',
        clubName: 'CLB CNTT',
        description: 'Integration test for campaign list',
        applicationStartDate: '2026-12-01T00:00:00+07:00',
        applicationEndDate: '2026-12-15T23:59:59+07:00',
        interviewDate: '2026-12-20',
        instructions: 'Integration test',
        positions: [{ name: 'Test Role', department: 'Test', quota: 2, description: 'd', requirements: 'r' }],
      },
    });
    assert.equal(created.status, 201, created.text);
    const newId = created.json.data.id;
    assert.ok(newId, 'created campaign should have a real database ID');

    const list = await api('GET', '/api/campaigns', { token: execToken });
    assert.equal(list.status, 200, list.text);
    assert.ok(Array.isArray(list.json?.data), 'campaign list should be an array');
    assert.ok(
      list.json.data.some((c) => c.id === newId),
      `newly created campaign ${newId} should appear in the Executive campaign list`
    );
  });

  it('Campaign remains accessible after a fresh login (retrieve by real ID)', async () => {
    const created = await api('POST', '/api/campaigns', {
      token: execToken,
      body: {
        name: 'Fresh login access test',
        clubName: 'CLB CNTT',
        description: 'Integration test for fresh login access',
        applicationStartDate: '2026-12-01T00:00:00+07:00',
        applicationEndDate: '2026-12-15T23:59:59+07:00',
        interviewDate: '2026-12-20',
        instructions: 'Integration test',
        positions: [{ name: 'Test Role', department: 'Test', quota: 2, description: 'd', requirements: 'r' }],
      },
    });
    assert.equal(created.status, 201, created.text);
    const newId = created.json.data.id;

    // Simulate fresh login: obtain a new token for the same executive
    const freshToken = await login('exec@clubflow.test', 'exec-demo');
    assert.ok(freshToken, 'fresh login should return a token');

    const detail = await api('GET', `/api/campaigns/${newId}`, { token: freshToken });
    assert.equal(detail.status, 200, detail.text);
    assert.equal(detail.json?.data?.id, newId);
    assert.equal(detail.json?.data?.name, 'Fresh login access test');
  });

  it('Executive can retrieve and select a newly created campaign by its real ID', async () => {
    const created = await api('POST', '/api/campaigns', {
      token: execToken,
      body: {
        name: 'Real ID selection test',
        clubName: 'CLB CNTT',
        description: 'Integration test for real ID selection',
        applicationStartDate: '2026-12-01T00:00:00+07:00',
        applicationEndDate: '2026-12-15T23:59:59+07:00',
        interviewDate: '2026-12-20',
        instructions: 'Integration test',
        positions: [{ name: 'Test Role', department: 'Test', quota: 2, description: 'd', requirements: 'r' }],
      },
    });
    assert.equal(created.status, 201, created.text);
    const newId = created.json.data.id;

    // The campaign's real database ID (not a hardcoded seed ID) must be usable
    const detail = await api('GET', `/api/campaigns/${newId}`, { token: execToken });
    assert.equal(detail.status, 200, detail.text);
    assert.equal(detail.json?.data?.id, newId);
    assert.equal(detail.json?.data?.status, 'DRAFT');
    assert.ok(Array.isArray(detail.json?.data?.positions), 'campaign should include positions');
  });

  it('Editing follows the campaign lifecycle rules (DRAFT editable, CONFIRMED locked)', async () => {
    // DRAFT campaign can be edited
    const created = await api('POST', '/api/campaigns', {
      token: execToken,
      body: {
        name: 'Lifecycle edit test',
        clubName: 'CLB CNTT',
        description: 'Integration test for lifecycle editing',
        applicationStartDate: '2026-12-01T00:00:00+07:00',
        applicationEndDate: '2026-12-15T23:59:59+07:00',
        interviewDate: '2026-12-20',
        instructions: 'Integration test',
        positions: [{ name: 'Test Role', department: 'Test', quota: 2, description: 'd', requirements: 'r' }],
      },
    });
    assert.equal(created.status, 201, created.text);
    const draftId = created.json.data.id;

    const edited = await api('PATCH', `/api/campaigns/${draftId}`, {
      token: execToken,
      body: { name: 'Updated draft name' },
    });
    assert.equal(edited.status, 200, edited.text);
    assert.equal(edited.json?.data?.name, 'Updated draft name');

    // CONFIRMED campaign (campaign_002) cannot be edited
    const locked = await api('PATCH', '/api/campaigns/campaign_002', {
      token: execToken,
      body: { name: 'Should not change' },
    });
    assert.equal(locked.status, 409, locked.text);
    assert.equal(locked.json?.error?.code, 'CAMPAIGN_LOCKED');
  });

  it('Existing seeded campaigns still work', async () => {
    // campaign_001 exists in seed (COMPLETED after C9/C10 workflow)
    const seed = await api('GET', '/api/campaigns/campaign_001', { token: execToken });
    assert.equal(seed.status, 200, seed.text);
    assert.equal(seed.json?.data?.id, 'campaign_001');

    // campaign_002 exists in seed (CONFIRMED)
    const confirmed = await api('GET', '/api/campaigns/campaign_002', { token: execToken });
    assert.equal(confirmed.status, 200, confirmed.text);
    assert.equal(confirmed.json?.data?.id, 'campaign_002');

    // campaign_slots exists in seed (DRAFT)
    const draft = await api('GET', '/api/campaigns/campaign_slots', { token: execToken });
    assert.equal(draft.status, 200, draft.text);
    assert.equal(draft.json?.data?.id, 'campaign_slots');
  });

  it('Campaign visible on public homepage is discoverable in Executive management by real ID', async () => {
    // Create and open a campaign so it is publicly visible (OPEN status)
    const created = await api('POST', '/api/campaigns', {
      token: execToken,
      body: {
        name: 'Public discovery regression test',
        clubName: 'CLB CNTT',
        description: 'Regression test for public-to-executive campaign discovery',
        applicationStartDate: '2026-12-01T00:00:00+07:00',
        applicationEndDate: '2026-12-15T23:59:59+07:00',
        interviewDate: '2026-12-20',
        instructions: 'Regression test',
        positions: [{ name: 'Test Role', department: 'Test', quota: 2, description: 'd', requirements: 'r' }],
      },
    });
    assert.equal(created.status, 201, created.text);
    const newId = created.json.data.id;
    assert.ok(newId && newId.startsWith('campaign_'), 'campaign must have a real database ID');

    // Publish it so it becomes publicly visible
    const opened = await api('POST', `/api/campaigns/${newId}/open`, { token: execToken });
    assert.equal(opened.status, 200, opened.text);
    assert.equal(opened.json?.data?.status, 'OPEN');

    // 1. The campaign is visible on the public homepage (no auth)
    const publicList = await api('GET', '/api/campaigns');
    assert.equal(publicList.status, 200, publicList.text);
    assert.ok(
      publicList.json?.data.some((c) => c.id === newId),
      `newly created campaign ${newId} must appear in the public campaign list`
    );

    // 2. The same campaign is visible in Executive management (with auth)
    const execList = await api('GET', '/api/campaigns', { token: execToken });
    assert.equal(execList.status, 200, execList.text);
    assert.ok(
      execList.json?.data.some((c) => c.id === newId),
      `newly created campaign ${newId} must appear in the Executive campaign list`
    );

    // 3. The campaign can be retrieved by its real ID (public endpoint)
    const publicDetail = await api('GET', `/api/campaigns/${newId}`);
    assert.equal(publicDetail.status, 200, publicDetail.text);
    assert.equal(publicDetail.json?.data?.id, newId);
    assert.equal(publicDetail.json?.data?.status, 'OPEN');

    // 4. The campaign can be retrieved by its real ID (Executive endpoint)
    const execDetail = await api('GET', `/api/campaigns/${newId}`, { token: execToken });
    assert.equal(execDetail.status, 200, execDetail.text);
    assert.equal(execDetail.json?.data?.id, newId);

    // 5. The real ID (not a hardcoded seed ID) is usable for editing
    const updated = await api('PATCH', `/api/campaigns/${newId}`, {
      token: execToken,
      body: { name: 'Updated public discovery test' },
    });
    assert.equal(updated.status, 200, updated.text);
    assert.equal(updated.json?.data?.name, 'Updated public discovery test');
  });
});