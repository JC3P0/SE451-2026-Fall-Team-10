import { Router } from 'express';
import { resolve, join } from 'node:path';
import { fail, requireRole, toId } from '../util/http.js';
import { localTimestamp, parseDate } from '../util/time.js';
import { singleFile, checkFile, storeFile } from '../util/upload.js';
import { ENDORSEMENT_TYPES, ENDORSEMENT_LABELS } from '../services/aircraft.js';
import { CURRENCY, currencyOf } from '../services/eligibility.js';

const DOC_TYPES = ['certificate', 'medical', 'flight_review', 'landings_90_day', 'endorsement'];
const CURRENCY_TYPES = CURRENCY.map((c) => c.item);

const ENDORSEMENT_SELECT = `
  SELECT e.*, u.name AS pilot_name FROM endorsements e JOIN users u ON u.id = e.user_id`;

/** Endorsement object (docs/API.md). */
function toEndorsement(e) {
  return {
    id: e.id, pilotId: e.user_id, pilotName: e.pilot_name, type: e.type, status: e.status,
    documentId: e.document_id, uploadedAt: e.created_at, reviewedBy: e.reviewed_by,
    cfiCertificateNumber: e.cfi_certificate_number, reviewedAt: e.reviewed_at, note: e.review_note,
  };
}

function toDocument(d) {
  return {
    id: d.id, type: d.doc_type, endorsementType: d.endorsement_type, originalName: d.original_name,
    mimeType: d.mime_type, sizeBytes: d.size_bytes, dateSigned: d.date_signed, expiresOn: d.expires_on,
    uploadedAt: d.uploaded_at,
  };
}

function loadPendingEndorsement(db, idParam) {
  const id = toId(idParam);
  const e = id && db.prepare(`${ENDORSEMENT_SELECT} WHERE e.id = ?`).get(id);
  if (!e) fail(404, 'That endorsement does not exist.');
  if (e.status !== 'Pending') fail(400, `This endorsement has already been reviewed (${e.status}).`);
  return e;
}

// Pilot credentials, uploads, and CFI endorsement review.
export function credentialRoutes() {
  const r = Router();

  // FR_15, FR_14: the logged-in user's own credentials (Figure 3).
  r.get('/credentials', (req, res) => {
    const { db, clock } = req.app.locals;
    const uid = req.user.id;
    res.json({
      currency: currencyOf(db, uid, clock.now()),
      endorsements: db.prepare(`${ENDORSEMENT_SELECT} WHERE e.user_id = ? ORDER BY e.created_at, e.id`).all(uid).map(toEndorsement),
      documents: db.prepare('SELECT * FROM documents WHERE user_id = ? ORDER BY uploaded_at, id').all(uid).map(toDocument),
    });
  });

  // FR_13: upload a certificate, medical or endorsement as PDF/JPG/PNG up to 10 MB.
  // FR_14: an endorsement upload starts Pending. FR_15: a currency upload sets its expiration date.
  r.post('/credentials/uploads', requireRole('Renter Pilot', 'CFI'), singleFile, (req, res) => {
    const { db, clock, uploadDir } = req.app.locals;
    const { type, endorsementType, expiresOn, dateSigned } = req.body ?? {};
    // Validate everything before storing anything (nothing is stored on error).
    checkFile(req.file);
    if (!DOC_TYPES.includes(type)) fail(400, `Upload not saved: the document type must be one of ${DOC_TYPES.join(', ')}.`);
    if (type === 'endorsement' && !ENDORSEMENT_TYPES.includes(endorsementType)) {
      fail(400, `Upload not saved: choose the endorsement type (${ENDORSEMENT_TYPES.join(', ')}).`);
    }
    if (CURRENCY_TYPES.includes(type) && !parseDate(expiresOn)) {
      fail(400, 'Upload not saved: enter the expiration date (YYYY-MM-DD) for this currency item (FR_15).');
    }
    if (expiresOn !== undefined && expiresOn !== '' && !parseDate(expiresOn)) fail(400, 'Upload not saved: the expiration date must be YYYY-MM-DD.');
    if (dateSigned !== undefined && dateSigned !== '' && !parseDate(dateSigned)) fail(400, 'Upload not saved: the date signed must be YYYY-MM-DD.');

    const stamp = localTimestamp(clock.now());
    const stored = storeFile(uploadDir, `doc-${req.user.id}`, req.file);
    const result = db.transaction(() => {
      const info = db
        .prepare(`INSERT INTO documents (user_id, doc_type, endorsement_type, original_name, stored_name, mime_type,
                    size_bytes, date_signed, expires_on, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(req.user.id, type, type === 'endorsement' ? endorsementType : null, req.file.originalname, stored,
          req.file.mimetype, req.file.size, dateSigned || null, expiresOn || null, stamp);
      const docId = Number(info.lastInsertRowid);
      let endorsementId = null;
      if (type === 'endorsement') {
        endorsementId = Number(db
          .prepare(`INSERT INTO endorsements (user_id, type, status, document_id, created_at) VALUES (?, ?, 'Pending', ?, ?)`)
          .run(req.user.id, endorsementType, docId, stamp).lastInsertRowid);
      }
      if (CURRENCY_TYPES.includes(type)) {
        // FR_15: a newer upload replaces the stored date (D-43).
        db.prepare(`INSERT INTO currency_items (user_id, item, expires_on, document_id, updated_at) VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT (user_id, item) DO UPDATE SET expires_on = excluded.expires_on,
                      document_id = excluded.document_id, updated_at = excluded.updated_at`)
          .run(req.user.id, type, expiresOn, docId, stamp);
      }
      return { docId, endorsementId };
    })();

    const document = toDocument(db.prepare('SELECT * FROM documents WHERE id = ?').get(result.docId));
    const body = { document };
    if (result.endorsementId) {
      body.endorsement = toEndorsement(db.prepare(`${ENDORSEMENT_SELECT} WHERE e.id = ?`).get(result.endorsementId));
      body.message = `${ENDORSEMENT_LABELS[endorsementType]} endorsement uploaded. It is Pending and counts toward eligibility after a CFI approves it.`;
    } else if (CURRENCY_TYPES.includes(type)) {
      const label = CURRENCY.find((c) => c.item === type).label;
      body.message = `${label} uploaded. Expiration date saved: ${expiresOn}.`;
    } else {
      body.message = `Document "${document.originalName}" uploaded.`;
    }
    res.status(201).json(body);
  });

  // FR_13, FR_14: the owner, any CFI and Administrators can open an uploaded document (D-42).
  r.get('/documents/:id/file', (req, res) => {
    const { db, uploadDir } = req.app.locals;
    const id = toId(req.params.id);
    const d = id && db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
    if (!d) fail(404, 'That document does not exist.');
    if (d.user_id !== req.user.id && !['CFI', 'Administrator'].includes(req.user.role)) {
      fail(403, "You can only open your own documents. CFIs and Administrators can open pilots' documents.");
    }
    res.type(d.mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${d.original_name.replace(/"/g, '')}"`);
    res.sendFile(join(resolve(uploadDir), d.stored_name));
  });

  // FR_14: CFI review queue, oldest first.
  r.get('/endorsements/pending', requireRole('CFI'), (req, res) => {
    const rows = req.app.locals.db
      .prepare(`${ENDORSEMENT_SELECT} WHERE e.status = 'Pending' ORDER BY e.created_at, e.id`).all();
    res.json({ endorsements: rows.map(toEndorsement) });
  });

  // FR_14: only a CFI approves, and must enter a CFI certificate number (D-02).
  r.post('/endorsements/:id/approve', requireRole('CFI'), (req, res) => {
    const { db, clock } = req.app.locals;
    const cert = req.body?.cfiCertificateNumber;
    if (typeof cert !== 'string' || !cert.trim()) fail(400, 'Not approved: enter your CFI certificate number.');
    const e = loadPendingEndorsement(db, req.params.id);
    db.prepare(`UPDATE endorsements SET status = 'Approved', reviewed_by = ?, cfi_certificate_number = ?, reviewed_at = ?
                WHERE id = ?`).run(req.user.id, cert.trim(), localTimestamp(clock.now()), e.id);
    const updated = toEndorsement(db.prepare(`${ENDORSEMENT_SELECT} WHERE e.id = ?`).get(e.id));
    res.json({ endorsement: updated, message: `${ENDORSEMENT_LABELS[e.type]} endorsement for ${e.pilot_name} approved. It now counts toward eligibility.` });
  });

  // FR_14: a rejected endorsement never counts.
  r.post('/endorsements/:id/reject', requireRole('CFI'), (req, res) => {
    const { db, clock } = req.app.locals;
    const note = typeof req.body?.note === 'string' && req.body.note.trim() ? req.body.note.trim() : null;
    const e = loadPendingEndorsement(db, req.params.id);
    db.prepare(`UPDATE endorsements SET status = 'Rejected', reviewed_by = ?, review_note = ?, reviewed_at = ? WHERE id = ?`)
      .run(req.user.id, note, localTimestamp(clock.now()), e.id);
    const updated = toEndorsement(db.prepare(`${ENDORSEMENT_SELECT} WHERE e.id = ?`).get(e.id));
    res.json({ endorsement: updated, message: `${ENDORSEMENT_LABELS[e.type]} endorsement for ${e.pilot_name} rejected.` });
  });

  return r;
}
