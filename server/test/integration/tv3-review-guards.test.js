import { strict as assert } from 'node:assert';
import { before, beforeEach, after, describe, it } from 'node:test';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDatabase, getPool, closeDatabase } from '../../src/config/database.js';
import { updateCampaign } from '../../src/services/campaign.service.js';
import {
  generateSchedule, getSchedule, editScheduleEntry, confirmSchedule,
} from '../../src/services/schedule.service.js';
import { saveAssessment } from '../../src/services/assessment.service.js';
import { setFinalResult, publishFinalResult } from '../../src/services/result.service.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const databaseUrl = process.env.DATABASE_URL;
const testDatabase = databaseUrl && new URL(databaseUrl).pathname === '/clubflow_tv3_test';
const interviewDate = '2026-11-05';
const startTime = '2026-11-05T09:00:00+07:00';
const endTime = '2026-11-05T09:20:00+07:00';

async function seedTestDatabase() {
  for (const script of ['scripts/migrate.js', 'scripts/seed.js']) {
    execFileSync(process.execPath, [path.join(root, script)], {
      cwd: root,
      env: { ...process.env },
      stdio: 'inherit',
    });
  }
}

async function generateDraft() {
  await getPool().query("UPDATE campaigns SET status = 'CLOSED' WHERE id = 'campaign_001'");
  return generateSchedule('campaign_001', {
    date: interviewDate,
    startTime: '09:00',
    endTime: '11:00',
    slotDuration: 20,
  });
}

async function addExternalReservation() {
  await getPool().query(
    `INSERT INTO schedules
     (campaign_id, interview_date, start_time, end_time, slot_duration, status)
     VALUES ('campaign_002', $1, '09:00', '09:20', 20, 'CONFIRMED')`,
    [interviewDate]
  );
  await getPool().query(
    `INSERT INTO interviews
     (id, campaign_id, application_id, interviewer_id, room_id,
      start_time, end_time, status)
     VALUES ('interview_101', 'campaign_002', 'application_101',
             'u-int-comms', 'room_a', $1, $2, 'CONFIRMED')`,
    [startTime, endTime]
  );
}

describe('TV3 review guards', { skip: !databaseUrl }, () => {
  before(async () => {
    if (!testDatabase) {
      throw new Error('TV3 integration tests require clubflow_tv3_test');
    }
    initDatabase();
  });

  beforeEach(seedTestDatabase);

  after(async () => {
    if (testDatabase) await closeDatabase();
  });

  it('locks the interview date after a draft and checks legacy mismatches at confirmation', async () => {
    await generateDraft();

    await assert.rejects(
      () => updateCampaign('campaign_001', { interviewDate: '2026-11-06' }),
      (error) => error.status === 409 && error.code === 'CAMPAIGN_LOCKED'
    );
    const { rows } = await getPool().query(
      "SELECT TO_CHAR(interview_date, 'YYYY-MM-DD') AS date FROM campaigns WHERE id = 'campaign_001'"
    );
    assert.equal(rows[0].date, interviewDate);

    // Simulate a draft created before the guard existed.
    await getPool().query("UPDATE campaigns SET interview_date = '2026-11-06' WHERE id = 'campaign_001'");
    await assert.rejects(
      () => confirmSchedule('campaign_001'),
      (error) => error.status === 409 &&
        error.code === 'CONFIRMATION_NOT_ALLOWED' &&
        error.details.dateMatches === false
    );
    const { rows: campaigns } = await getPool().query(
      "SELECT status FROM campaigns WHERE id = 'campaign_001'"
    );
    assert.equal(campaigns[0].status, 'CLOSED');
  });

  it('sees another campaign during edit, confirmation and regeneration', async () => {
    await generateDraft();
    await addExternalReservation();

    await assert.rejects(
      () => editScheduleEntry('campaign_001', 'interview_002', {
        startTime, endTime, interviewerId: 'u-int-comms', roomId: 'room_b',
      }),
      (error) => error.status === 409 && error.code === 'SCHEDULE_CONFLICT'
    );
    await assert.rejects(
      () => confirmSchedule('campaign_001'),
      (error) => error.status === 409 &&
        error.code === 'CONFIRMATION_NOT_ALLOWED' &&
        error.details.conflicts.includes('A02')
    );

    await generateDraft();
    const regenerated = await getSchedule('campaign_001');
    const a02 = regenerated.entries.find((entry) => entry.applicationId === 'application_002');
    assert.equal(a02.status, 'UNASSIGNED');
    for (const entry of regenerated.entries) {
      if (!entry.startTime) continue;
      const overlapsExternal = Date.parse(entry.startTime) < Date.parse(endTime) &&
        Date.parse(startTime) < Date.parse(entry.endTime);
      if (overlapsExternal) {
        assert.notEqual(entry.interviewer?.id, 'u-int-comms');
        assert.notEqual(entry.room?.id, 'room_a');
      }
    }
  });

  it('locks assessments after publishing or completing the campaign', async () => {
    const pool = getPool();
    await pool.query("UPDATE campaigns SET status = 'CONFIRMED' WHERE id = 'campaign_001'");
    await pool.query(
      `INSERT INTO schedules
       (campaign_id, interview_date, start_time, end_time, slot_duration, status)
       VALUES ('campaign_001', $1, '09:00', '11:00', 20, 'CONFIRMED')`,
      [interviewDate]
    );
    await pool.query(
      `INSERT INTO interviews
       (id, campaign_id, application_id, interviewer_id, room_id,
        start_time, end_time, status)
       VALUES ('interview_001', 'campaign_001', 'application_001',
               'u-int-content', 'room_a', $1, $2, 'COMPLETED')`,
      ['2026-11-05T09:40:00+07:00', '2026-11-05T10:00:00+07:00']
    );

    const interviewer = { id: 'u-int-content', role: 'INTERVIEWER' };
    const assessment = { score: 4, recommendation: 'PASS', comments: 'Initial review' };
    await saveAssessment('interview_001', interviewer, assessment);
    await setFinalResult('application_001', { status: 'PASS' });
    await publishFinalResult('application_001');
    await assert.rejects(
      () => saveAssessment('interview_001', interviewer, { ...assessment, score: 1 }),
      (error) => error.status === 409 && error.code === 'ASSESSMENT_LOCKED'
    );

    await pool.query(
      "UPDATE results SET published = FALSE, published_at = NULL WHERE application_id = 'application_001'"
    );
    await pool.query("UPDATE campaigns SET status = 'COMPLETED' WHERE id = 'campaign_001'");
    await assert.rejects(
      () => saveAssessment('interview_001', interviewer, { ...assessment, score: 1 }),
      (error) => error.status === 409 && error.code === 'ASSESSMENT_LOCKED'
    );
  });
});
