/**
 * Phase 1 route stub. Every API route answers HTTP 501 until Phase 2 implements it.
 * @param {string} requirementIds e.g. 'FR_01'
 */
export function notImplemented(requirementIds) {
  return (req, res) => {
    res.status(501).json({
      error: `Not implemented yet (${requirementIds}). Planned for Phase 2.`,
      requirement: requirementIds,
    });
  };
}
