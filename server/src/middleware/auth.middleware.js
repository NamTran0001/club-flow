// Authentication middleware (ClubFlow backend convention §3.3).
// Reads the Authorization header, requires the Bearer scheme, verifies the JWT
// signature and expiration, loads the current user from the database, rejects
// missing / deleted / disabled accounts, and attaches a sanitized user object
// to req.user. Never trusts a user ID, email or role from the request body.
import { findActiveUserById } from '../repositories/user.repository.js';
import { verifyAccessToken } from '../utils/jwt.js';

export async function authenticateToken(req, res, next) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return res.status(401).json({
      success: false,
      message: 'Authentication is required',
      error: { code: 'UNAUTHORIZED' },
    });
  }

  const token = match[1].trim();
  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch (error) {
    // Expired, wrong signature, alg: none, tampered payload, malformed token.
    return res.status(401).json({
      success: false,
      message: 'Authentication is required',
      error: { code: 'UNAUTHORIZED' },
    });
  }

  const userId = payload && payload.sub ? payload.sub : null;
  if (!userId || typeof userId !== 'string') {
    return res.status(401).json({
      success: false,
      message: 'Authentication is required',
      error: { code: 'UNAUTHORIZED' },
    });
  }

  let user;
  try {
    user = await findActiveUserById(userId);
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Unexpected server error',
      error: { code: 'INTERNAL_SERVER_ERROR' },
    });
  }

  if (!user) {
    // Missing, deleted or disabled account.
    return res.status(401).json({
      success: false,
      message: 'Authentication is required',
      error: { code: 'UNAUTHORIZED' },
    });
  }

  req.user = {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    ...(user.student_id ? { studentId: user.student_id } : {}),
  };
  next();
}
