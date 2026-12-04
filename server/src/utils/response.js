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

function decimalInteger(value) {
  return typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
}

export function parsePagination(query) {
  const page = query.page === undefined ? 1 : decimalInteger(query.page);
  const limit = query.limit === undefined ? 10 : decimalInteger(query.limit);
  const details = {};

  if (!Number.isSafeInteger(page) || page < 1) {
    details.page = 'Must be a positive integer';
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    details.limit = 'Must be an integer from 1 to 100';
  }
  if (!details.page && !details.limit && !Number.isSafeInteger((page - 1) * limit)) {
    details.page = 'Page is outside the supported range';
  }
  if (Object.keys(details).length) {
    throw new HttpError(400, 'Invalid pagination', 'VALIDATION_ERROR', { details });
  }

  return { page, limit };
}
