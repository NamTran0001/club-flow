// Role-based authorization middleware (ClubFlow backend convention §5).
// Usage: router.get('/path', authenticateToken, authorizeRoles('EXECUTIVE'), controller)
export function authorizeRoles(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication is required',
        error: { code: 'UNAUTHORIZED' },
      });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission for this action',
        error: { code: 'FORBIDDEN' },
      });
    }
    next();
  };
}
