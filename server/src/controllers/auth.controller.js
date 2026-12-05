// Auth controller (C2). Thin layer: reads request, calls service, sends response.
import { authenticate as svcAuthenticate } from '../services/auth.service.js';

export async function login(req, res, next) {
  try {
    const body = req.body ?? {};
    const { accessToken, user } = await svcAuthenticate(body.email, body.password);
    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data: { accessToken, user },
    });
  } catch (error) {
    next(error);
  }
}

export async function me(req, res) {
  // authenticateToken has already loaded and sanitized req.user.
  return res.status(200).json({ success: true, data: req.user });
}

export async function logout(req, res) {
  // Stateless JWT: the server issues no revocation. The client clears its token.
  return res.status(200).json({ success: true, message: 'Logout successful' });
}
