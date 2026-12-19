/**
 * Shared hardening helpers for Pages Functions (Phase C, 2026-12-19).
 * Underscore-prefixed dir → not routed, importable only from sibling functions.
 */

// Pages Functions bypass the site _headers file, so security headers must be
// set per-response here.
export const NO_SNIFF = { 'X-Content-Type-Options': 'nosniff' };

/**
 * C0 — constant-time string compare. SHA-256 both inputs first, so the
 * comparison runs on fixed-length digests (no length/early-exit leakage) and
 * input length can't be probed via timing.
 */
export async function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const enc = new TextEncoder();
  const [da, db] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const va = new Uint8Array(da), vb = new Uint8Array(db);
  let diff = 0;
  for (let i = 0; i < va.length; i++) diff |= va[i] ^ vb[i];
  return diff === 0;
}
