#!/usr/bin/env node
// ClubFlow seed script.
// Runs migrations, then loads deterministic starting data into an empty or
// already-seeded database. Running it again always produces the same state.
// Used by `npm run seed` and by the test suite.
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { initDatabase, getPool, closeDatabase } from '../src/config/database.js';

// Load .env from the project root so this script works when run directly
// (e.g. from test suites via execFileSync) without relying on the parent
// process environment already having DATABASE_URL.
dotenv.config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../.env') });

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(ROOT, 'uploads');

// --------------------------------------------------------------------------
// Demo accounts (e-mail/password from FRONTEND.md demo accounts table).
// Passwords are hashed with bcryptjs before storage.
// --------------------------------------------------------------------------
const USERS = [
  {
    id: 'u-exec',
    email: 'exec@clubflow.test',
    password: 'exec-demo',
    fullName: 'Nguyễn Thu Hà',
    role: 'EXECUTIVE',
    studentId: null,
  },
  {
    id: 'u-studentA',
    email: 'studenta@clubflow.test',
    password: 'studenta-demo',
    fullName: 'Nguyễn Minh Anh',
    role: 'APPLICANT',
    studentId: '24120101',
  },
  {
    id: 'u-studentB',
    email: 'studentb@clubflow.test',
    password: 'studentb-demo',
    fullName: 'Lê Thu Hà',
    role: 'APPLICANT',
    studentId: '24120103',
  },
  {
    id: 'u-studentC',
    email: 'studentc@clubflow.test',
    password: 'studentc-demo',
    fullName: 'Phạm Quốc Bảo',
    role: 'APPLICANT',
    studentId: '24120104',
  },
  {
    id: 'u-studentD',
    email: 'studentd@clubflow.test',
    password: 'studentd-demo',
    fullName: 'Đỗ Đức Thắng',
    role: 'APPLICANT',
    studentId: '24120105',
  },
  {
    id: 'u-studentE',
    email: 'studente@clubflow.test',
    password: 'studente-demo',
    fullName: 'Võ Mai Linh',
    role: 'APPLICANT',
    studentId: '24120106',
  },
  {
    id: 'u-studentF',
    email: 'studentf@clubflow.test',
    password: 'studentf-demo',
    fullName: 'Bùi Quang Huy',
    role: 'APPLICANT',
    studentId: '24120107',
  },
  {
    id: 'u-studentG',
    email: 'studentg@clubflow.test',
    password: 'studentg-demo',
    fullName: 'Nguyễn Hoàng Phương Thảo Như Quỳnh',
    role: 'APPLICANT',
    studentId: '24120108',
  },
  {
    id: 'u-int-content',
    email: 'int-content@clubflow.test',
    password: 'int-content-demo',
    fullName: 'Phan Minh Đức',
    role: 'INTERVIEWER',
    studentId: null,
  },
  {
    id: 'u-int-comms',
    email: 'int-comms@clubflow.test',
    password: 'int-comms-demo',
    fullName: 'Trần Thanh Tùng',
    role: 'INTERVIEWER',
    studentId: null,
  },
  {
    id: 'u-int-tech',
    email: 'int-tech@clubflow.test',
    password: 'int-tech-demo',
    fullName: 'Ngô Ngọc Yến',
    role: 'INTERVIEWER',
    studentId: null,
  },
];

// --------------------------------------------------------------------------
// Minimal deterministic PDF content for seeded CVs.
// --------------------------------------------------------------------------
function makePdfBytes(filename) {
  const title = Buffer.from(filename, 'utf8');
  const header = '%PDF-1.4\n';
  const body = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n4 0 obj\n<< /Length ${title.length} >>\nstream\n`;
  const endstream = 'endstream\nendobj\n';
  const xref = 'xref\n0 5\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \n0000000000 00000 n \n';
  const trailer = 'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n';
  const startxref = String(
    header.length + body.length + title.length + endstream.length + xref.length + trailer.length
  ) + '\n%%EOF\n';
  const parts = [header, body, title, endstream, xref, trailer, startxref];
  return Buffer.concat(parts.map((p) => Buffer.from(p, 'utf8')));
}

// --------------------------------------------------------------------------
// Campaigns, positions, slots and applications mirror mock/data/ so that the
// contract examples in docs/api/ execute against a matching seed state.
// --------------------------------------------------------------------------
const CAMPAIGNS = [
  {
    id: 'campaign_001',
    name: 'Tuyển thành viên CLB Công nghệ thông tin 2026',
    clubName: 'CLB Công nghệ thông tin',
    description: 'Tìm kiếm thành viên cho các ban Nội dung, Truyền thông và Kỹ thuật.',
    instructions: 'Nộp CV PDF tối đa 5 MB, thư động lực tối đa 300 từ và chọn khung giờ phỏng vấn.',
    status: 'OPEN',
    applicationStartDate: '2026-10-15T00:00:00+07:00',
    applicationEndDate: '2026-10-30T23:59:59+07:00',
    interviewDate: '2026-11-05',
    positions: [
      { id: 'position_001', department: 'Ban Nội dung', name: 'Content Creator', quota: 2, description: 'Viết nội dung và kế hoạch truyền thông.', requirements: 'Viết tiếng Việt rõ ràng.' },
      { id: 'position_002', department: 'Ban Truyền thông', name: 'Communications Officer', quota: 3, description: 'Điều phối kênh truyền thông của câu lạc bộ.', requirements: 'Có kinh nghiệm quản lý fanpage là lợi thế.' },
      { id: 'position_003', department: 'Ban Kỹ thuật', name: 'Technical Member', quota: 2, description: 'Phát triển website quản lý hoạt động câu lạc bộ.', requirements: 'Biết HTML/CSS cơ bản.' },
    ],
  },
  {
    id: 'campaign_002',
    name: 'Tuyển thành viên CLB Công nghệ thông tin 2025',
    clubName: 'CLB Công nghệ thông tin',
    description: 'Chiến dịch tuyển thành viên năm 2025 đã kết thúc.',
    instructions: 'Hồ sơ đã đóng.',
    status: 'CONFIRMED',
    applicationStartDate: '2025-10-01T00:00:00+07:00',
    applicationEndDate: '2025-10-20T23:59:59+07:00',
    interviewDate: '2025-11-05',
    positions: [
      { id: 'position_101', department: 'Ban Nội dung', name: 'Content Creator', quota: 1, description: 'Viết nội dung cho câu lạc bộ.', requirements: 'Viết tốt.' },
    ],
  },
  {
    id: 'campaign_slots',
    name: 'Interview slot contract fixture',
    clubName: 'CLB Công nghệ thông tin',
    description: '',
    instructions: '',
    status: 'DRAFT',
    applicationStartDate: '2026-12-01T00:00:00+07:00',
    applicationEndDate: '2026-12-15T23:59:59+07:00',
    interviewDate: '2026-12-20',
    positions: [],
  },
];

const SLOTS = [
  { id: 'slot_001', campaignId: 'campaign_001', startTime: '2026-11-05T09:00:00+07:00', endTime: '2026-11-05T09:20:00+07:00' },
  { id: 'slot_002', campaignId: 'campaign_001', startTime: '2026-11-05T09:20:00+07:00', endTime: '2026-11-05T09:40:00+07:00' },
  { id: 'slot_003', campaignId: 'campaign_001', startTime: '2026-11-05T09:40:00+07:00', endTime: '2026-11-05T10:00:00+07:00' },
  { id: 'slot_004', campaignId: 'campaign_001', startTime: '2026-11-05T10:00:00+07:00', endTime: '2026-11-05T10:20:00+07:00' },
  { id: 'slot_005', campaignId: 'campaign_001', startTime: '2026-11-05T10:20:00+07:00', endTime: '2026-11-05T10:40:00+07:00' },
  { id: 'slot_006', campaignId: 'campaign_001', startTime: '2026-11-05T10:40:00+07:00', endTime: '2026-11-05T11:00:00+07:00' },
  { id: 'slot_101', campaignId: 'campaign_002', startTime: '2025-11-05T09:00:00+07:00', endTime: '2025-11-05T09:20:00+07:00' },
  { id: 'slot_100', campaignId: 'campaign_002', startTime: '2025-11-05T09:20:00+07:00', endTime: '2025-11-05T09:40:00+07:00' },
  { id: 'slot_900', campaignId: 'campaign_slots', startTime: '2026-12-20T09:00:00+07:00', endTime: '2026-12-20T09:20:00+07:00' },
];

const APPLICATIONS = [
  {
    id: 'application_001',
    campaignId: 'campaign_001',
    positionId: 'position_001',
    applicantId: 'u-studentA',
    studentId: '24120101',
    fullName: 'Nguyễn Minh Anh',
    email: 'studenta@clubflow.test',
    phone: '0901234567',
    cvFileName: 'A01-NguyenMinhAnh-CV.pdf',
    motivationStatement: 'Em đã có kinh nghiệm quản lý fanpage học thuật và mong muốn tham gia Ban Nội dung.',
    status: 'SHORTLISTED',
    submittedAt: '2026-10-18T09:15:00+07:00',
    internalNotes: 'Portfolio tốt, phù hợp định hướng nội dung.',
    reviewedAt: '2026-10-25T10:00:00+07:00',
    availabilitySlotIds: ['slot_001', 'slot_003'],
  },
  {
    id: 'application_002',
    campaignId: 'campaign_001',
    positionId: 'position_002',
    applicantId: 'u-studentA',
    studentId: '24120101',
    fullName: 'Nguyễn Minh Anh',
    email: 'studenta@clubflow.test',
    phone: '0901234567',
    cvFileName: 'A02-NguyenMinhAnh-CV.pdf',
    motivationStatement: 'Em mong muốn tham gia Ban Truyền thông để phát triển kỹ năng truyền thông.',
    status: 'SHORTLISTED',
    submittedAt: '2026-10-18T09:20:00+07:00',
    internalNotes: 'Kinh nghiệm truyền thông tốt.',
    reviewedAt: '2026-10-25T10:05:00+07:00',
    availabilitySlotIds: ['slot_001'],
  },
  {
    id: 'application_003',
    campaignId: 'campaign_001',
    positionId: 'position_002',
    applicantId: 'u-studentB',
    studentId: '24120103',
    fullName: 'Lê Thu Hà',
    email: 'studentb@clubflow.test',
    phone: '0902345678',
    cvFileName: 'A03-LeThuHa-CV.pdf',
    motivationStatement: 'Em mong muốn tham gia Ban Truyền thông để học hỏi và đóng góp cho câu lạc bộ.',
    status: 'SHORTLISTED',
    submittedAt: '2026-10-19T08:30:00+07:00',
    internalNotes: 'Thái độ tích cực.',
    reviewedAt: '2026-10-25T10:10:00+07:00',
    availabilitySlotIds: ['slot_002'],
  },
  {
    id: 'application_004',
    campaignId: 'campaign_001',
    positionId: 'position_001',
    applicantId: 'u-studentC',
    studentId: '24120104',
    fullName: 'Phạm Quốc Bảo',
    email: 'studentc@clubflow.test',
    phone: '0903456789',
    cvFileName: 'A04-PhamQuocBao-CV.pdf',
    motivationStatement: 'Em mong muốn tham gia Ban Nội dung để rèn luyện kỹ năng viết.',
    status: 'SHORTLISTED',
    submittedAt: '2026-10-20T14:00:00+07:00',
    internalNotes: 'Bài viết mẫu rõ ràng.',
    reviewedAt: '2026-10-25T10:15:00+07:00',
    availabilitySlotIds: ['slot_002'],
  },
  {
    id: 'application_005',
    campaignId: 'campaign_001',
    positionId: 'position_003',
    applicantId: 'u-studentD',
    studentId: '24120105',
    fullName: 'Đỗ Đức Thắng',
    email: 'studentd@clubflow.test',
    phone: '0904567890',
    cvFileName: 'A05-DoDucThang-CV.pdf',
    motivationStatement: 'Em mong muốn tham gia Ban Kỹ thuật để đóng góp xây dựng sản phẩm web của CLB.',
    status: 'SHORTLISTED',
    submittedAt: '2026-10-21T11:45:00+07:00',
    internalNotes: 'Có nền tảng lập trình.',
    reviewedAt: '2026-10-25T10:20:00+07:00',
    availabilitySlotIds: ['slot_001'],
  },
  {
    id: 'application_006',
    campaignId: 'campaign_001',
    positionId: 'position_002',
    applicantId: 'u-studentE',
    studentId: '24120106',
    fullName: 'Võ Mai Linh',
    email: 'studente@clubflow.test',
    phone: '0905678901',
    cvFileName: 'A06-VoMaiLinh-CV.pdf',
    motivationStatement: 'Em mong muốn tham gia Ban Truyền thông để nâng cao kỹ năng viết bài.',
    status: 'PENDING',
    submittedAt: '2026-10-22T16:10:00+07:00',
    internalNotes: '',
    reviewedAt: null,
    availabilitySlotIds: ['slot_003'],
  },
  {
    id: 'application_007',
    campaignId: 'campaign_001',
    positionId: 'position_001',
    applicantId: 'u-studentF',
    studentId: '24120107',
    fullName: 'Bùi Quang Huy',
    email: 'studentf@clubflow.test',
    phone: '0906789012',
    cvFileName: 'A07-BuiQuangHuy-CV.pdf',
    motivationStatement: 'Em mong muốn tham gia Ban Nội dung để học hỏi.',
    status: 'REJECTED',
    submittedAt: '2026-10-23T10:00:00+07:00',
    internalNotes: 'Chưa đáp ứng yêu cầu viết.',
    reviewedAt: '2026-10-25T10:25:00+07:00',
    availabilitySlotIds: ['slot_004'],
  },
  {
    id: 'application_008',
    campaignId: 'campaign_001',
    positionId: 'position_003',
    applicantId: 'u-studentG',
    studentId: '24120108',
    fullName: 'Nguyễn Hoàng Phương Thảo Như Quỳnh',
    email: 'studentg@clubflow.test',
    phone: '0907890123',
    cvFileName: 'A08-NguyenHoangPhuongThaoNhuQuynh-CV.pdf',
    motivationStatement: 'Em mong muốn tham gia Ban Kỹ thuật để đóng góp cho các hoạt động sinh viên.',
    status: 'PENDING',
    submittedAt: '2026-10-24T09:00:00+07:00',
    internalNotes: '',
    reviewedAt: null,
    availabilitySlotIds: ['slot_004'],
  },
  {
    id: 'application_101',
    campaignId: 'campaign_002',
    positionId: 'position_101',
    applicantId: 'u-studentB',
    studentId: '24120103',
    fullName: 'Lê Thu Hà',
    email: 'studentb@clubflow.test',
    phone: '0902345678',
    cvFileName: 'A101-LeThuHa-CV.pdf',
    motivationStatement: 'Em mong muốn tham gia câu lạc bộ.',
    status: 'SHORTLISTED',
    submittedAt: '2025-10-10T09:00:00+07:00',
    internalNotes: 'Hồ sơ năm 2025.',
    reviewedAt: '2025-10-21T09:00:00+07:00',
    availabilitySlotIds: ['slot_101'],
  },
  {
    id: 'application_100',
    campaignId: 'campaign_002',
    positionId: 'position_101',
    applicantId: 'u-studentA',
    studentId: '24120101',
    fullName: 'Nguyễn Minh Anh',
    email: 'studenta@clubflow.test',
    phone: '0901234567',
    cvFileName: 'A100-NguyenMinhAnh-CV.pdf',
    motivationStatement: 'Em mong muốn tham gia câu lạc bộ.',
    status: 'SHORTLISTED',
    submittedAt: '2025-10-10T09:00:00+07:00',
    internalNotes: 'Hồ sơ năm 2025.',
    reviewedAt: '2025-10-21T09:00:00+07:00',
    availabilitySlotIds: ['slot_100'],
  },
];

function nextId(prefix, existing) {
  let max = 0;
  for (const id of existing) {
    const m = String(id).match(new RegExp(`^${prefix}_(\\d+)$`));
    if (m) max = Math.max(max, Number.parseInt(m[1], 10));
  }
  return `${prefix}_${String(max + 1).padStart(3, '0')}`;
}

async function clearTables(client) {
  // Dependency-safe delete order.
  await client.query('DELETE FROM interviews');
  await client.query('DELETE FROM schedules');
  await client.query('DELETE FROM interviewer_availability');
  await client.query('DELETE FROM interviewer_positions');
  await client.query('DELETE FROM applications');
  await client.query('DELETE FROM slots');
  await client.query('DELETE FROM positions');
  await client.query('DELETE FROM campaigns');
  await client.query('DELETE FROM users');
  await client.query('DELETE FROM rooms');
}

async function main() {
  const uploadDir = path.resolve(process.env.UPLOAD_DIR || path.join(ROOT, 'uploads'));
  fs.mkdirSync(uploadDir, { recursive: true });

  const pool = initDatabase();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(20261207)');
    await clearTables(client);

    // Users
    for (const u of USERS) {
      const passwordHash = await bcrypt.hash(u.password, 10);
      await client.query(
        `INSERT INTO users (id, email, password_hash, full_name, role, student_id, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [u.id, u.email, passwordHash, u.fullName, u.role, u.studentId, true]
      );
    }

    // Demo interview rooms.
    for (const room of [
      { id: 'room_a', name: 'Phòng A', location: 'Tầng 2 (Media Lab)' },
      { id: 'room_b', name: 'Phòng B', location: 'Tầng 2 (Phòng họp)' },
      { id: 'room_c', name: 'Phòng C', location: 'Tầng 3 (Phòng Kỹ thuật)' },
    ]) {
      await client.query(
        'INSERT INTO rooms (id, name, location) VALUES ($1, $2, $3)',
        [room.id, room.name, room.location]
      );
    }

    // Campaigns, positions, slots
    for (const c of CAMPAIGNS) {
      await client.query(
        `INSERT INTO campaigns (id, name, club_name, description, instructions, status, application_start_date, application_end_date, interview_date)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [c.id, c.name, c.clubName, c.description, c.instructions, c.status, c.applicationStartDate, c.applicationEndDate, c.interviewDate]
      );
      for (const p of c.positions) {
        await client.query(
          `INSERT INTO positions (id, campaign_id, name, department, quota, description, requirements)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [p.id, c.id, p.name, p.department, p.quota, p.description, p.requirements]
        );
      }
    }
    for (const s of SLOTS) {
      await client.query(
        `INSERT INTO slots (id, campaign_id, start_time, end_time) VALUES ($1, $2, $3, $4)`,
        [s.id, s.campaignId, s.startTime, s.endTime]
      );
    }

    // Demo interviewer assignments.
    for (const [interviewerId, campaignId, positionId] of [
      ['u-int-content', 'campaign_001', 'position_001'],
      ['u-int-comms', 'campaign_001', 'position_002'],
      ['u-int-tech', 'campaign_001', 'position_003'],
      ['u-int-comms', 'campaign_002', 'position_101'],
    ]) {
      await client.query(
        `INSERT INTO interviewer_positions
        (interviewer_id, campaign_id, position_id)
        VALUES ($1, $2, $3)`,
        [interviewerId, campaignId, positionId]
      );
    }

    // Demo availability. Times include the Vietnam timezone offset.
    for (const [id, interviewerId, campaignId, startTime, endTime] of [
      ['availability_001', 'u-int-content', 'campaign_001',
        '2026-11-05T09:00:00+07:00', '2026-11-05T11:00:00+07:00'],
      ['availability_002', 'u-int-content', 'campaign_001',
        '2026-11-05T11:20:00+07:00', '2026-11-05T12:00:00+07:00'],
      ['availability_011', 'u-int-comms', 'campaign_001',
        '2026-11-05T09:00:00+07:00', '2026-11-05T11:00:00+07:00'],
      ['availability_012', 'u-int-comms', 'campaign_002',
        '2025-11-05T09:00:00+07:00', '2025-11-05T11:00:00+07:00'],
      ['availability_022', 'u-int-tech', 'campaign_001',
        '2026-11-05T10:00:00+07:00', '2026-11-05T10:20:00+07:00'],
    ]) {
      await client.query(
        `INSERT INTO interviewer_availability
        (id, interviewer_id, campaign_id, start_time, end_time, is_available)
        VALUES ($1, $2, $3, $4, $5, TRUE)`,
        [id, interviewerId, campaignId, startTime, endTime]
      );
    }

    // Applications + CV files
    const existingAppIds = APPLICATIONS.map((a) => a.id);
    for (const a of APPLICATIONS) {
      const storageName = `${a.id}-${crypto.randomBytes(8).toString('hex')}.pdf`;
      const storagePath = path.join(uploadDir, storageName);
      const pdfBytes = makePdfBytes(a.cvFileName);
      fs.writeFileSync(storagePath, pdfBytes);
      await client.query(
        `INSERT INTO applications (id, campaign_id, position_id, applicant_id, student_id, full_name, email, phone, cv_file_name, cv_size_bytes, cv_storage_name, motivation_statement, availability_slot_ids, status, submitted_at, internal_notes, reviewed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)`,
        [
          a.id, a.campaignId, a.positionId, a.applicantId, a.studentId, a.fullName,
          a.email, a.phone, a.cvFileName, pdfBytes.length, storageName,
          a.motivationStatement, JSON.stringify(a.availabilitySlotIds), a.status,
          a.submittedAt, a.internalNotes, a.reviewedAt,
        ]
      );
    }
    // Historical interview for the assessment and result API examples.
    await client.query(
      `INSERT INTO schedules
       (campaign_id, interview_date, start_time, end_time, slot_duration, status)
       VALUES ('campaign_002', '2025-11-05', '09:00', '09:40', 20, 'CONFIRMED')`
    );

    await client.query(
      `INSERT INTO interviews
       (id, campaign_id, application_id, interviewer_id, room_id,
        start_time, end_time, status)
       VALUES (
         'interview_101', 'campaign_002', 'application_101', 'u-int-comms',
         'room_a', '2025-11-05T09:00:00+07:00',
         '2025-11-05T09:20:00+07:00', 'COMPLETED'
       )`
    );

        // Published historical result for Student A's notification examples.
    await client.query(
      `INSERT INTO interviews
       (id, campaign_id, application_id, interviewer_id, room_id,
        start_time, end_time, status)
       VALUES ('interview_100', 'campaign_002', 'application_100', 'u-int-comms',
               'room_a', '2025-11-05T09:20:00+07:00',
               '2025-11-05T09:40:00+07:00', 'COMPLETED')`
    );

    await client.query(
      `INSERT INTO assessments
       (id, interview_id, score, recommendation, comments, submitted_at)
       VALUES ('assessment_100', 'interview_100', 5, 'PASS',
               'Đáp ứng yêu cầu tuyển thành viên.', '2025-11-05T10:00:00+07:00')`
    );

    await client.query(
      `INSERT INTO results
       (application_id, status, published, decided_at, published_at)
       VALUES ('application_100', 'PASS', TRUE,
               '2025-11-06T09:00:00+07:00', '2025-11-06T10:00:00+07:00')`
    );

    await client.query(
      `INSERT INTO notifications
       (id, application_id, applicant_id, type, title, message, is_read, created_at)
       VALUES ('notification_001', 'application_100', 'u-studentA', 'RESULT_PUBLISHED',
               'Kết quả tuyển thành viên', 'Đơn A100 của bạn đã có kết quả: PASS.',
               FALSE, '2025-11-06T10:00:00+07:00')`
    );

    await client.query('COMMIT');
    console.log(`Seeded ${USERS.length} users, ${CAMPAIGNS.length} campaigns, ${SLOTS.length} slots, ${APPLICATIONS.length} applications.`);
    console.log(`CV files stored in ${uploadDir}`);
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Seed failed:', error);
    throw error;
  } finally {
    client.release();
    await closeDatabase();
  }
}

main().catch((error) => {
  console.error('Seed script failed:', error);
  process.exit(1);
});
