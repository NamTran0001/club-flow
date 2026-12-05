// Shared user repository (ClubFlow backend convention §2.3).
// All user database access goes through this module. Other modules must not
// reimplement user SQL queries.
import { getPool } from '../config/database.js';

// Return the full user record (includes password_hash) or null.
// Used internally by authentication; never returned to the client.
export async function findUserById(id) {
  const { rows } = await getPool().query(
    'SELECT id, email, password_hash, full_name, role, student_id, is_active, created_at, updated_at FROM users WHERE id = $1',
    [id]
  );
  return rows[0] || null;
}

export async function findUserByEmail(email) {
  const { rows } = await getPool().query(
    'SELECT id, email, password_hash, full_name, role, student_id, is_active, created_at, updated_at FROM users WHERE email = $1',
    [email]
  );
  return rows[0] || null;
}

export async function createUser(userData) {
  const {
    id, email, passwordHash, fullName, role, studentId, isActive = true,
  } = userData;
  const { rows } = await getPool().query(
    `INSERT INTO users (id, email, password_hash, full_name, role, student_id, is_active)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, email, full_name, role, student_id, is_active, created_at, updated_at`,
    [id, email, passwordHash, fullName, role, studentId, isActive]
  );
  return rows[0];
}

// Only these request fields may become a column name. A null prototype keeps
// keys such as "__proto__" or "constructor" from resolving to Object members.
const USER_COLUMNS = Object.assign(Object.create(null), {
  email: 'email',
  passwordHash: 'password_hash',
  fullName: 'full_name',
  role: 'role',
  studentId: 'student_id',
  isActive: 'is_active',
});

export async function updateUser(id, data) {
  const fields = [];
  const values = [];
  let i = 1;
  for (const [key, value] of Object.entries(data)) {
    if (!Object.hasOwn(USER_COLUMNS, key) || value === undefined) continue;
    fields.push(`${USER_COLUMNS[key]} = $${i}`);
    values.push(value);
    i += 1;
  }
  fields.push(`updated_at = NOW()`);
  values.push(id);
  const { rows } = await getPool().query(
    `UPDATE users SET ${fields.join(', ')} WHERE id = $${i} RETURNING id, email, full_name, role, student_id, is_active, created_at, updated_at`,
    values
  );
  return rows[0] || null;
}

// Sanitized public user object (never includes password_hash).
export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    ...(user.student_id ? { studentId: user.student_id } : {}),
  };
}

export async function findActiveUserById(id) {
  const user = await findUserById(id);
  if (!user || !user.is_active) return null;
  return user;
}

export async function findActiveUserByEmail(email) {
  const user = await findUserByEmail(email);
  if (!user || !user.is_active) return null;
  return user;
}
