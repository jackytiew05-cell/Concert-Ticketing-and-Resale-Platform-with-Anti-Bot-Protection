/**
 * detection.js — rate-limit / bot-detection logic.
 *
 * Agreed function signature (published for Aanandha):
 *
 *   assess(ip: string, userId: string | null, nowMs?: number)
 *     → { decision: "allow" | "cooldown", reasons: string[] }
 *
 * Rules
 * ──────
 * 1. Per-USER cooldown: if the same userId has booked within COOLDOWN_MS,
 *    return "cooldown".  userId takes priority over IP so that shared Wi-Fi
 *    (many users, same IP) is NOT penalised on its own.
 *
 * 2. Per-IP burst guard: if more than IP_BURST_LIMIT *distinct* userIds (or
 *    anonymous attempts) have been seen from the same IP within BURST_WINDOW_MS,
 *    return "cooldown".  This catches a single bot cycling fake accounts from
 *    one IP, while allowing a coffee-shop full of real fans (each with their own
 *    userId) to book freely — the threshold is set high enough that normal
 *    shared-Wi-Fi usage stays under it.
 *
 * 3. Anonymous burst: if userId is null and the IP has fired more than
 *    ANON_BURST_LIMIT anonymous attempts in BURST_WINDOW_MS, return "cooldown".
 *
 * Stock is never touched here — the route handler calls assess() first and only
 * calls reserveTicket() on "allow".
 */

const COOLDOWN_MS = 30_000;       // 30 s between bookings for the same user
const IP_BURST_LIMIT = 10;        // distinct users/anon attempts per IP per window
const BURST_WINDOW_MS = 60_000;   // 1-minute sliding window for IP burst
const ANON_BURST_LIMIT = 3;       // anonymous attempts per IP per window

/**
 * lastBookedAt: Map<userId, timestampMs>
 * ipLog:        Map<ip, Array<{ userId: string|null, ts: number }>>
 */
const lastBookedAt = new Map();
const ipLog = new Map();

/**
 * assess(ip, userId, nowMs?)
 *   → { decision: "allow" | "cooldown", reasons: string[] }
 *
 * @param {string}        ip      - request IP address
 * @param {string|null}   userId  - authenticated user ID, or null for anonymous
 * @param {number}        [nowMs] - override for current time (test injection)
 */
function assess(ip, userId, nowMs = Date.now()) {
  const reasons = [];

  // ── 1. Per-user cooldown ───────────────────────────────────────────────────
  if (userId !== null) {
    const last = lastBookedAt.get(userId);
    if (last !== undefined && nowMs - last < COOLDOWN_MS) {
      const waitSec = Math.ceil((COOLDOWN_MS - (nowMs - last)) / 1000);
      reasons.push(`User ${userId} is in cooldown. Try again in ${waitSec}s.`);
      return { decision: "cooldown", reasons };
    }
  }

  // ── 2 & 3. IP burst guard ─────────────────────────────────────────────────
  const windowStart = nowMs - BURST_WINDOW_MS;
  const log = (ipLog.get(ip) || []).filter((e) => e.ts >= windowStart);

  // Count distinct userIds from this IP in the window
  const distinctUsers = new Set(log.map((e) => e.userId).filter((u) => u !== null));
  if (distinctUsers.size >= IP_BURST_LIMIT) {
    reasons.push(
      `Too many booking attempts from IP ${ip} (${distinctUsers.size} accounts in 1 min).`
    );
    return { decision: "cooldown", reasons };
  }

  // Count anonymous attempts from this IP in the window
  const anonCount = log.filter((e) => e.userId === null).length;
  if (userId === null && anonCount >= ANON_BURST_LIMIT) {
    reasons.push(
      `Too many anonymous booking attempts from IP ${ip} (${anonCount + 1} in 1 min).`
    );
    return { decision: "cooldown", reasons };
  }

  // ── Record this attempt ────────────────────────────────────────────────────
  log.push({ userId, ts: nowMs });
  ipLog.set(ip, log);

  return { decision: "allow", reasons: [] };
}

/**
 * recordBooking(userId, nowMs?)
 * Call this after a ticket is successfully reserved to start the user cooldown.
 *
 * @param {string} userId
 * @param {number} [nowMs]
 */
function recordBooking(userId, nowMs = Date.now()) {
  if (userId !== null) {
    lastBookedAt.set(userId, nowMs);
  }
}

/** Clear all state — for tests. */
function resetDetection() {
  lastBookedAt.clear();
  ipLog.clear();
}

module.exports = { assess, recordBooking, resetDetection };
