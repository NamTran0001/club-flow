// Optional authentication middleware. Attaches req.user when a valid bearer
// token is present, but does NOT fail when no token is provided. Used by
// public endpoints that return more data to authenticated executives.
import { findActiveUserById } from '../repositories/user.repository.js';
import { verifyAccessToken } from '../utils/jwt.js';

export async function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return next();

  const token = match[1].trim();
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    // Invalid token on a public endpoint: treat as visitor (no req.user).
    return next();
  }

  const userId = payload && payload.sub ? payload.sub : null;
  if (!userId || typeof userId !== 'string') return next();

  try {
    const user = await findActiveUserById(userId);
    if (user) {
      req.user = {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        ...(user.student_id ? { studentId: user.student_id } : {}),
      };
    }
  } catch {
    // Ignore DB errors on optional auth; visitor sees public data only.
  }
  next();
}
