'use strict';

// TicketGuard detection module.
// Pure, dependency-free. The booking API calls evaluate() BEFORE touching stock.
// Key rule: an IP address on its own never causes a cooldown, so fans on the
// same Wi-Fi are not punished. We key behaviour on device/session instead.

const DEFAULT_CONFIG = {
  windowMs: 10_000,        // look-back window for counting attempts
  maxAttemptsPerWindow: 3, // attempts allowed per device/session in the window
  cooldownMs: 30_000,      // how long a flagged device/session is slowed down
};

function createDetector(options = {}) {
  const config = { ...DEFAULT_CONFIG, ...(options.config || {}) };
  const now = options.now || (() => Date.now());

  const attempts = new Map();  // identityKey -> number[] (timestamps)
  const cooldowns = new Map(); // identityKey -> cooldown end timestamp
  const ipDevices = new Map(); // ip -> Set of identity keys (info only)

  function identityOf(req) {
    if (req.deviceId) return `device:${req.deviceId}`;
    if (req.sessionId) return `session:${req.sessionId}`;
    // No device/session: fall back to IP + user agent so two different
    // browsers on one shared network are still told apart.
    return `anon:${req.ip || 'unknown'}|${req.userAgent || 'unknown'}`;
  }

  function evaluate(req = {}) {
    const t = req.timestamp ?? now();
    const key = identityOf(req);
    const reasons = [];

    // Record the attempt (allowed or not) and trim the window.
    const recent = (attempts.get(key) || []).filter((ts) => t - ts < config.windowMs);
    recent.push(t);
    attempts.set(key, recent);

    if (req.ip) {
      if (!ipDevices.has(req.ip)) ipDevices.set(req.ip, new Set());
      ipDevices.get(req.ip).add(key);
    }
    const sharedNetwork = req.ip ? ipDevices.get(req.ip).size > 1 : false;

    const cooldownEnd = cooldowns.get(key);
    if (cooldownEnd && t < cooldownEnd) {
      reasons.push(`cooldown active for ${Math.ceil((cooldownEnd - t) / 1000)}s after repeated attempts`);
    }

    if (recent.length > config.maxAttemptsPerWindow) {
      reasons.push(
        `${recent.length} booking attempts from the same device/session in ${config.windowMs / 1000}s (limit ${config.maxAttemptsPerWindow})`
      );
    }

    if (reasons.length === 0) {
      return { decision: 'allow', reasons: [], retryAfterMs: 0, sharedNetwork };
    }

    // Start (or keep) a cooldown. Don't extend an active one on every retry,
    // so a real fan who mashed the button is not locked out forever.
    const end = cooldownEnd && t < cooldownEnd ? cooldownEnd : t + config.cooldownMs;
    cooldowns.set(key, end);
    return { decision: 'cooldown', reasons, retryAfterMs: end - t, sharedNetwork };
  }

  function reset() {
    attempts.clear();
    cooldowns.clear();
    ipDevices.clear();
  }

  return { evaluate, reset, config };
}

module.exports = { createDetector, DEFAULT_CONFIG };
