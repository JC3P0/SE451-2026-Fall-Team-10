// The only place in the application allowed to read the system time (AGENTS.md §5).
// All other code must call clock.now().

/** Real wall-clock time. */
export const systemClock = {
  now() {
    return new Date();
  },
};

/**
 * Real time plus a demo offset in milliseconds (DEMO_PLAN.md §1, "Jump ahead").
 * `getOffsetMs` is called on every read so the offset can live in the database.
 * src/server.js wires this to the `settings` table (key 'demo_offset_ms').
 */
export function createOffsetClock(getOffsetMs = () => 0) {
  return {
    usesDemoOffset: true, // lets the Demo tools change the offset
    now() {
      return new Date(systemClock.now().getTime() + Number(getOffsetMs() || 0));
    },
  };
}
