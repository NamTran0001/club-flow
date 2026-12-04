import multer from 'multer';

// Centralized error-handling middleware (ClubFlow backend convention §4.4).
// One error handler for the whole app. Never exposes stack traces, SQL errors,
// filesystem paths, secrets or internal implementation details to clients.
export function errorMiddleware(err, req, res, next) {
  if (res.headersSent) return next(err);

  // Malformed JSON body -> 400 VALIDATION_ERROR (not 500)
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).type('application/json').json({
      success: false,
      message: 'Malformed JSON request body',
      error: { code: 'VALIDATION_ERROR' },
    });
  }
  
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

  if (status >= 500) {
    const requestId = req.id || 'unknown';
    console.error(`[${requestId}] Unhandled error:`, err);
    return res.status(status).json({
      success: false,
      message: 'Unexpected server error',
      error: { code: 'INTERNAL_SERVER_ERROR' },
    });
  }

  // Build the error body. `code` is always present. `details` (a field map)
  // stays nested for validation errors. Contextual fields such as
  // existingApplicationId/existingApplicationCode are promoted to the top level
  // of `error` so they match the contract (docs/api/applications.md duplicate example).
  const reserved = new Set(['name', 'message', 'stack', 'status', 'code', 'details']);
  const errorBody = { code };
  if (err.details !== undefined) errorBody.details = err.details;
  for (const [key, value] of Object.entries(err)) {
    if (!reserved.has(key) && value !== undefined) errorBody[key] = value;
  }

  res.status(status).type('application/json').json({
    success: false,
    message,
    error: errorBody,
  });
}
