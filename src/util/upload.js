// FR_13 / FR_06 file rules: PDF, JPG or PNG, at most 10 MB (D-42).
import multer from 'multer';
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fail } from './http.js';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB = 10,485,760 bytes; exactly 10 MB is allowed

const ALLOWED = {
  '.pdf': ['application/pdf'],
  '.jpg': ['image/jpeg'],
  '.jpeg': ['image/jpeg'],
  '.png': ['image/png'],
};

/** multer middleware: one file in field `file`, kept in memory until it is validated. */
export const singleFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
}).single('file');

/** Throws 400 unless the upload is a PDF, JPG or PNG (extension AND MIME type) of at most 10 MB. */
export function checkFile(file) {
  if (!file) fail(400, 'No file was uploaded. Choose a PDF, JPG or PNG file of up to 10 MB.');
  const ext = extname(file.originalname || '').toLowerCase();
  if (!ALLOWED[ext] || !ALLOWED[ext].includes(file.mimetype)) {
    fail(400, `"${file.originalname}" is not allowed. Upload a PDF, JPG or PNG file of up to 10 MB.`);
  }
  if (file.size > MAX_UPLOAD_BYTES) fail(413, 'The file is larger than 10 MB. Upload a PDF, JPG or PNG file of 10 MB or less.');
}

/** Write a validated upload to uploadDir under a random name. Returns the stored name. */
export function storeFile(uploadDir, prefix, file) {
  const stored = `${prefix}-${randomBytes(12).toString('hex')}${extname(file.originalname).toLowerCase()}`;
  writeFileSync(join(uploadDir, stored), file.buffer);
  return stored;
}
