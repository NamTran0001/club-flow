// Authentication service (ClubFlow backend convention §2.2, §3).
// Business rules for sign-in: password hashing with bcryptjs, constant-time
// comparison, identical failure message for unknown email and wrong password.
import bcrypt from 'bcryptjs';
import { findActiveUserByEmail, publicUser } from '../repositories/user.repository.js';
import { signAccessToken } from '../utils/jwt.js';

const SALT_ROUNDS = 10;

export async function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function comparePassword(plainPassword, passwordHash) {
  return bcrypt.compare(plainPassword, passwordHash);
}

/**
 * Authenticate a user by email and password.
 * Returns { user, accessToken } on success or throws an AuthenticationError.
 * Unknown email and wrong password produce the SAME failure (no enumeration).
 */
export async function authenticate(email, password) {
  if (typeof email !== 'string' || typeof password !== 'string') {
    const error = new Error('Validation failed');
    error.status = 400;
    error.code = 'VALIDATION_ERROR';
    error.details = {
      email: 'This field is required',
      password: 'This field is required',
    };
    throw error;
  }

  const user = await findActiveUserByEmail(email);
  // Always run bcrypt (even when the user is missing) so timing does not
  // reveal whether the email exists. The result is discarded for missing users.
  if (user) {
    await comparePassword(password, user.password_hash);
  } else {
    await comparePassword(password, '$2b$10$dummyhashforsomerealuserthatdoesnotexist');
  }

  if (!user) {
    const error = new Error('Invalid email or password');
    error.status = 401;
    error.code = 'INVALID_CREDENTIALS';
    throw error;
  }

  const passwordMatch = await comparePassword(password, user.password_hash);
  if (!passwordMatch) {
    const error = new Error('Invalid email or password');
    error.status = 401;
    error.code = 'INVALID_CREDENTIALS';
    throw error;
  }

  const accessToken = signAccessToken({ sub: user.id, role: user.role });
  return {
    user: publicUser(user),
    accessToken,
  };
}
