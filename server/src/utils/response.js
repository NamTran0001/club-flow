// Shared response handling consistent with docs/api/README.md §3-§4.
// Success shape: { success: true, message?, data, pagination? }
// Error shape:   { success: false, message, error: { code, details? } }

export function successResponse(data, { message, status = 200, pagination } = {}) {
  const body = { success: true, data };
  if (message) body.message = message;
  if (pagination !== undefined) body.pagination = pagination;
  return { status, body };
}

export function errorResponse(status, message, code, { details } = {}) {
  const error = { code };
  if (details !== undefined) error.details = details;
  return { status, body: { success: false, message, error } };
}

export class HttpError extends Error {
  constructor(status, message, code, { details } = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
