import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { systemClock } from './clock.js';

// Entry point for `npm start` (AGENTS.md §4, §5).
// Phase 2: seed the database when it does not exist, and use the demo-offset clock
// (createOffsetClock in clock.js) backed by the settings table.
const dbPath = fileURLToPath(new URL('../data/aero.db', import.meta.url));
const port = Number(process.env.PORT) || 3000;

const app = createApp({ dbPath, clock: systemClock });
app.listen(port, () => {
  console.log(`Aero listening on http://localhost:${port}`);
});
