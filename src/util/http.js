// Shared HTTP helpers: errors as JSON (docs/API.md "Status codes") and permission checks.
import multer from 'multer';

export class HttpError extends Error {
  /**
   * @param {number} status HTTP status
   * @param {string} message human-readable sentence (the `error` field)
   * @param {object} [extra] extra fields merged into the JSON body
   */
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

/** Throw an HttpError. */
export function fail(status, message, extra) {
  throw new HttpError(status, message, extra);
}

/** Middleware: allow only the given roles (403 otherwise). Permission checks live on the server. */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      next(new HttpError(403, `This action is only available to: ${roles.join(', ')}.`));
      return;
    }
    next();
  };
}

/** Parse a positive integer route/query id, or null. */
export function toId(value) {
  const n = typeof value === 'number' ? value : /^\d+$/.test(String(value ?? '')) ? Number(value) : NaN;
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** Last-resort JSON error handler. */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, ...err.extra });
    return;
  }
  if (err instanceof multer.MulterError) {
    // FR_13: files over 10 MB
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'The file is larger than 10 MB. Upload a PDF, JPG or PNG file of 10 MB or less.' });
      return;
    }
    res.status(400).json({ error: `Upload failed: ${err.message}.` });
    return;
  }
  // QR_02: a database trigger refused an overlapping booking/block (should never be reached,
  // because the transactions check first; reported as a conflict, not a server error).
  if (typeof err.message === 'string' && err.message.startsWith('QR_02:')) {
    res.status(409).json({ error: 'That time slot is no longer free on this aircraft. Choose another time or aircraft.', blocked: true, standbyOffered: false,
      reasons: [{ code: 'OVERLAP', item: null, message: 'The slot overlaps a confirmed booking or a maintenance block.', regulation: null }],
      nextStep: 'Choose another time or aircraft.' });
    return;
  }
  if (err.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'The request body is not valid JSON.' });
    return;
  }
  if (err.type === 'entity.too.large') {
    res.status(413).json({ error: 'The request body is too large.' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
}
