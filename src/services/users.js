// FR_01, FR_02: user accounts.

export const ROLES = Object.freeze(['Renter Pilot', 'CFI', 'Mechanic', 'Administrator']);

/** Public user object: never includes the password hash. */
export function toUser(row) {
  return row ? { id: row.id, name: row.name, email: row.email, role: row.role } : null;
}

export function findUserById(db, id) {
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function findUserByEmail(db, email) {
  // users.email is COLLATE NOCASE, so the match is case-insensitive (D-23).
  return db.prepare('SELECT * FROM users WHERE email = ?').get(email);
}
