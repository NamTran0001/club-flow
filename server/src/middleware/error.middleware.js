import multer from 'multer';

// Centralized error-handling middleware (ClubFlow backend convention §4.4).
// One error handler for the whole app. Never exposes stack traces, SQL errors,
// filesystem paths, secrets or internal implementation details to clients.
export function errorMiddleware(err, req, res, next) {
  // Multer upload errors (e.g. file exceeds the 5 MB limit).
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        success: false,
        message: 'CV must not exceed 5 MB',
        error: { code: 'CV_TOO_LARGE' },
      });
    }
    return res.status(400).json({
      success: false,
      message: 'Invalid file upload',
      error: { code: 'VALIDATION_ERROR' },
    });
  }

  const status = err.status || 500;
  const code = err.code || 'INTERNAL_SERVER_ERROR';
  const message = err.message || 'Unexpected server error';

  if (status === 500) {
    const requestId = req.id || 'unknown';
    console.error(`[${requestId}] Unhandled error:`, err);
  }

  res.status(status).type('application/json').json({
    success: false,
    message,
    error: { code },
  });
}
