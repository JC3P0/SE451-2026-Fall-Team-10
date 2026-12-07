// Starts Aero for the Playwright tests on a TEMPORARY database (never data/aero.db).
// src/server.js seeds the new database with the demo data (KIT DEMO_PLAN.md §2) at start-up.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'aero-e2e-'));
process.env.AERO_DB_PATH = join(dir, 'aero.db');
process.env.AERO_UPLOAD_DIR = join(dir, 'uploads');
if (process.env.NODE_ENV === 'production') process.env.NODE_ENV = 'test'; // the tests need the Demo tools API

const cleanUp = () => rmSync(dir, { recursive: true, force: true });
process.on('exit', cleanUp);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => process.exit(0));

console.log(`E2E database: ${process.env.AERO_DB_PATH}`);
await import('../../src/server.js');
