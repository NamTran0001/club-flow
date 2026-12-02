// Shared JWT authentication utility (ClubFlow backend convention §3).
// Signs and verifies access tokens using JWT_SECRET. The secret is required:
// the server refuses to start without it (no insecure fallback).
import jwt from 'jsonwebtoken';

function requireSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret === '') {
    throw new Error('JWT_SECRET environment variable is required. Set it in server/.env (copy from .env.example).');
  }
  return secret;
}

export function getJwtSecret() {
  return requireSecret();
}

export function getTokenExpiration() {
  return process.env.JWT_EXPIRES_IN || '1h';
}

// Sign an access token. Payload contains only the subject (user id) and role.
export function signAccessToken(payload) {
  const secret = getJwtSecret();
  return jwt.sign(payload, secret, {
    expiresIn: getTokenExpiration(),
    algorithm: 'HS256',
    issuer: 'clubflow',
    audience: 'clubflow',
  });
}

// Verify an access token. Returns the decoded payload or throws.
// Rejects expired tokens, wrong signatures, alg: none, and tampered payloads.
export function verifyAccessToken(token) {
  const secret = getJwtSecret();
  return jwt.verify(token, secret, {
    algorithms: ['HS256'],
    issuer: 'clubflow',
    audience: 'clubflow',
  });
}

export function decodeTokenUnsafe(token) {
  // Intentionally does NOT verify the signature. Only used for logging/debugging,
  // never for authorization.
  return jwt.decode(token);
}
