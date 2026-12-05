import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import app from '../../src/app.js';
import { initDatabase, closeDatabase } from '../../src/config/database.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ROOT = path.resolve(HERE, '../..');

let server;
let baseUrl;
let execToken;
let studentToken;
let interviewerToken;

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
  return {
    status: res.status,
    contentType: res.headers.get('content-type') || '',
    json,
    text,
  };
}

async function login(email, password) {
  const res = await api('POST', '/api/auth/login', {
    body: { email, password },
  });
  assert.equal(res.status, 200, `Login failed for ${email}: ${res.text}`);
  return res.json.data.accessToken;
}

describe('Executive — Application Review, Screening & Export (C7, R4, R7, S1, S4)', () => {
  before(async () => {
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
    interviewerToken = await login('int-content@clubflow.test', 'int-content-demo');
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await closeDatabase();
  });

  it('S4 Applicant and Interviewer cannot list, screen, view statistics, or export applications (403)', async () => {
    for (const token of [studentToken, interviewerToken]) {
      const list = await api('GET', '/api/applications?campaignId=campaign_001', { token });
      assert.equal(list.status, 403);
      assert.equal(list.json?.error?.code, 'FORBIDDEN');

      const stats = await api('GET', '/api/applications/statistics?campaignId=campaign_001', { token });
      assert.equal(stats.status, 403);

      const exp = await api('GET', '/api/applications/export?campaignId=campaign_001', { token });
      assert.equal(exp.status, 403);

      const screen = await api('PATCH', '/api/applications/application_001/screening', {
        token,
        body: { status: 'REJECTED' },
      });
      assert.equal(screen.status, 403);
    }

    // Executive CAN list applications
    const execList = await api('GET', '/api/applications?campaignId=campaign_001&status=SHORTLISTED&sortBy=submittedAt&order=asc', {
      token: execToken,
    });
    assert.equal(execList.status, 200);
    assert.equal(execList.json?.success, true);
    assert.equal(execList.json?.pagination?.totalItems, 5);
    assert.equal(execList.json?.data?.[0]?.applicationCode, 'A01');
    assert.equal(execList.json?.data?.[0]?.positionName, 'Content Creator');
  });

  it('S1 SQL injection payloads in search and sortBy do not return extra rows or 500', async () => {
    const sqliSearch = await api(
      'GET',
      `/api/applications?campaignId=campaign_001&search=${encodeURIComponent("' OR '1'='1")}`,
      { token: execToken }
    );
    assert.equal(sqliSearch.status, 200);
    assert.equal(sqliSearch.json?.data?.length, 0);

    const sqliSort = await api(
      'GET',
      `/api/applications?campaignId=campaign_001&sortBy=${encodeURIComponent("submittedAt; DROP TABLE users;--")}`,
      { token: execToken }
    );
    assert.notEqual(sqliSort.status, 500);
    assert.ok([200, 400].includes(sqliSort.status));
  });

  it('R4 screening A01 leaves A02 unchanged and keeps the internal note on A01 only', async () => {
    const res = await api('PATCH', '/api/applications/application_001/screening', {
      token: execToken,
      body: {
        status: 'REJECTED',
        internalNotes: 'Updated screening note for A01 only.',
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json?.data?.id, 'application_001');
    assert.equal(res.json?.data?.applicationCode, 'A01');
    assert.equal(res.json?.data?.status, 'REJECTED');
    assert.equal(res.json?.data?.internalNotes, 'Updated screening note for A01 only.');
    assert.ok(res.json?.data?.reviewedAt);

    // A02 (same student, different position) must remain SHORTLISTED with its own note
    const a02 = await api('GET', '/api/applications/application_002', { token: execToken });
    assert.equal(a02.status, 200);
    assert.equal(a02.json?.data?.status, 'SHORTLISTED');
    assert.equal(a02.json?.data?.internalNotes, 'Kinh nghiệm truyền thông tốt.');

    // S4: studentA reading A01 must NEVER see internalNotes
    const studentView = await api('GET', '/api/applications/application_001', { token: studentToken });
    assert.equal(studentView.status, 200);
    assert.equal('internalNotes' in studentView.json.data, false);
    assert.equal(studentView.text.includes('Updated screening note for A01 only.'), false);

    // Restore A01 back to SHORTLISTED for subsequent tests
    const restore = await api('PATCH', '/api/applications/application_001/screening', {
      token: execToken,
      body: {
        status: 'SHORTLISTED',
        internalNotes: 'Portfolio tốt, phù hợp định hướng nội dung.',
      },
    });
    assert.equal(restore.status, 200);
  });

  it('R7 screening an application in a CONFIRMED campaign is refused with 409 APPLICATION_LOCKED', async () => {
    // application_101 belongs to campaign_002 which is CONFIRMED
    const res = await api('PATCH', '/api/applications/application_101/screening', {
      token: execToken,
      body: { status: 'REJECTED', internalNotes: 'Should be blocked' },
    });
    assert.equal(res.status, 409);
    assert.equal(res.json?.error?.code, 'APPLICATION_LOCKED');
  });

  it('Executive can read application statistics for a campaign (200) and gets 400 when campaignId is missing', async () => {
    const missing = await api('GET', '/api/applications/statistics', { token: execToken });
    assert.equal(missing.status, 400);
    assert.equal(missing.json?.error?.code, 'VALIDATION_ERROR');

    const stats = await api('GET', '/api/applications/statistics?campaignId=campaign_001', {
      token: execToken,
    });
    assert.equal(stats.status, 200);
    assert.deepEqual(stats.json?.data, {
      campaignId: 'campaign_001',
      totalApplications: 8,
      pending: 2,
      shortlisted: 5,
      rejected: 1,
    });
  });

  it('Executive can export applications as CSV with applicationCode and without internalNotes', async () => {
    const res = await api('GET', '/api/applications/export?campaignId=campaign_001', {
      token: execToken,
    });
    assert.equal(res.status, 200);
    assert.ok(res.contentType.includes('text/csv'));
    assert.ok(res.text.startsWith('applicationCode,studentId,fullName,email,positionName,status,submittedAt'));
    assert.ok(res.text.includes('A01,24120101,'));
    // Internal notes must never be exported in CSV
    assert.equal(res.text.includes('Portfolio tốt, phù hợp định hướng nội dung.'), false);
  });
});