export function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  let status = err.statusCode || 500;
  let message = err.message || 'Internal server error';

  if (err.code === 'ER_DUP_ENTRY') {
    status = 409;
    const field = (String(err.sqlMessage || '').match(/for key '([^']+)'/) || [])[1] || 'field';
    message = `That ${field.replace(/^uq_\w+_/, '')} is already taken`;
  } else if (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_NO_REFERENCED_ROW') {
    status = 422;
    message = 'Referenced record does not exist';
  } else if (err.code === 'ER_DATA_TOO_LONG') {
    status = 422;
    message = 'A field value is too long';
  } else if (err.name === 'ZodError' && Array.isArray(err.issues)) {
    status = 422;
    message = err.issues.map((e) => e.message).join(', ');
  }

  if (status >= 500) console.error('[error]', err);
  res.status(status).json({ message });
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.statusCode = status;
  }
}
