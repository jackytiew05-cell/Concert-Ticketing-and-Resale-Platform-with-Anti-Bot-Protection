'use strict';

// TicketGuard detection module.
// Pure, dependency-free. The booking API calls evaluate() BEFORE touching stock.
// Key rule: an IP address on its own never causes a cooldown, so fans on the
// same Wi-Fi are not punished. Fans are tracked by device/session, and bots
// are blocked by their client fingerprint (IP + user agent + language).

const DEFAULT_CONFIG = {
  windowMs: 10_000,        // look-back window for counting attempts
  maxAttemptsPerWindow: 3, // attempts allowed per device/session in the window
  cooldownMs: 30_000,      // how long a flagged device/session is slowed down
  botBlockMs: 300_000,     // how long a detected bot fingerprint stays blocked
  rotationLimit: 5,        // distinct ids from one browser fingerprint...
  rotationWindowMs: 2_000, // ...within this time is faster than any group of fans
  maxEvents: 200,          // attempts kept for the live monitor
};

// User agents of scripts and automation tools, never a fan's browser.
const AUTOMATION_UA = /curl|wget|python|requests|aiohttp|httpx|axios|node-fetch|undici|go-http|java\/|okhttp|libwww|scrapy|headless|phantomjs|selenium|puppeteer|playwright|bot\b|spider|crawler/i;

function lowerKeys(headers = {}) {
  const out = {};
  for (const [k, v] of Object.entries(headers)) out[k.toLowerCase()] = v;
  return out;
}

function createDetector(options = {}) {
  const config = { ...DEFAULT_CONFIG, ...(options.config || {}) };
  const now = options.now || (() => Date.now());

  const attempts = new Map();  // identityKey -> number[] (timestamps)
  const cooldowns = new Map(); // identityKey -> { end, why }
  const ipDevices = new Map(); // ip -> Set of identity keys (info only)
  const botBlocks = new Map(); // fingerprint -> { end, why }
  const fingerprintIds = new Map(); // fingerprint -> Array<{ key, ts }>
  const events = [];
  const listeners = new Set();

  // A client fingerprint: network + browser identity. Fans on one Wi-Fi share
  // the IP but not usually the whole fingerprint, and a bot is blocked by its
  // fingerprint, never by the IP alone.
  function fingerprintOf(req, h) {
    return `${req.ip || 'unknown'}|${req.userAgent || ''}|${h['accept-language'] || ''}`;
  }

  // Signals that a single request came from a script, not a fan's browser.
  function botSignals(req, h) {
    const ua = req.userAgent || '';
    const found = [];
    if (ua && AUTOMATION_UA.test(ua)) {
      found.push(`automation tool detected (user agent "${ua.slice(0, 40)}")`);
    } else if (/mozilla/i.test(ua) && req.headers && !h['accept-language'] && !h['sec-fetch-mode']) {
      found.push('claims to be a browser but is missing headers every real browser sends');
    }
    return found;
  }

  function emit(event) {
    events.push(event);
    if (events.length > config.maxEvents) events.shift();
    for (const fn of listeners) {
      try { fn(event); } catch { /* a broken listener must not break booking */ }
    }
  }

  function identityOf(req) {
    if (req.deviceId) return `device:${req.deviceId}`;
    if (req.sessionId) return `session:${req.sessionId}`;
    // No device/session: fall back to IP + user agent so two different
    // browsers on one shared network are still told apart.
    return `anon:${req.ip || 'unknown'}|${req.userAgent || 'unknown'}`;
  }

  function evaluate(rawReq = {}) {
    const h = lowerKeys(rawReq.headers);
    const req = { ...rawReq, userAgent: rawReq.userAgent ?? h['user-agent'] };
    const t = req.timestamp ?? now();
    const key = identityOf(req);
    const fp = fingerprintOf(req, h);
    const result = decide(req, h, t, key, fp);
    emit({
      at: t,
      ip: req.ip || null,
      id: req.deviceId || req.sessionId || null,
      userAgent: req.userAgent || null,
      decision: result.decision,
      label: result.bot ? 'bot' : result.decision === 'allow' ? 'fan' : 'suspicious',
      reasons: result.reasons,
      sharedNetwork: result.sharedNetwork,
    });
    return result;
  }

  function decide(req, h, t, key, fp) {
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

    // 1. Already identified as a bot: stay blocked, whatever id it sends next.
    const block = botBlocks.get(fp);
    if (block && t < block.end) {
      return {
        decision: 'cooldown', bot: true, sharedNetwork, retryAfterMs: block.end - t,
        reasons: [`blocked as a bot for ${Math.ceil((block.end - t) / 1000)}s: ${block.why}`],
      };
    }

    // 2. Script signals: this request did not come from a fan's browser.
    //    Block the whole fingerprint, so switching ids does not help.
    const signals = botSignals(req, h);
    if (signals.length) {
      botBlocks.set(fp, { end: t + config.botBlockMs, why: signals[0] });
      return { decision: 'cooldown', bot: true, sharedNetwork, retryAfterMs: config.botBlockMs, reasons: signals };
    }

    // 3. One browser fingerprint cycling through ids at machine speed. Only
    //    this request is refused: fans with an identical phone on the same
    //    Wi-Fi share a fingerprint, so it is never blocked as a whole.
    if (req.userAgent) {
      const ids = (fingerprintIds.get(fp) || []).filter((e) => t - e.ts < config.rotationWindowMs);
      if (!ids.some((e) => e.key === key)) ids.push({ key, ts: t });
      fingerprintIds.set(fp, ids);
      if (ids.length >= config.rotationLimit) {
        return {
          decision: 'cooldown', bot: true, sharedNetwork, retryAfterMs: config.rotationWindowMs,
          reasons: [`${ids.length} different user ids from one browser in ${config.rotationWindowMs / 1000}s`],
        };
      }
    }

    const active = cooldowns.get(key);
    const cooldownEnd = active && t < active.end ? active.end : 0;
    if (cooldownEnd) {
      reasons.push(`cooldown active for ${Math.ceil((cooldownEnd - t) / 1000)}s ${active.why}`);
    }

    if (recent.length > config.maxAttemptsPerWindow) {
      reasons.push(
        `${recent.length} booking attempts from the same device/session in ${config.windowMs / 1000}s (limit ${config.maxAttemptsPerWindow})`
      );
    }

    if (reasons.length === 0) {
      return { decision: 'allow', bot: false, reasons: [], retryAfterMs: 0, sharedNetwork };
    }

    // Start (or keep) a cooldown. Don't extend an active one on every retry,
    // so a real fan who mashed the button is not locked out forever.
    const end = cooldownEnd || t + config.cooldownMs;
    if (!cooldownEnd) cooldowns.set(key, { end, why: 'after repeated attempts' });
    return { decision: 'cooldown', bot: false, reasons, retryAfterMs: end - t, sharedNetwork };
  }

  // Call after a ticket is reserved: the same device/session waits before
  // booking again. Never keyed on IP, so other fans on the Wi-Fi are unaffected.
  function recordBooking(req = {}) {
    const t = req.timestamp ?? now();
    cooldowns.set(identityOf(req), { end: t + config.cooldownMs, why: 'after a successful booking' });
  }

  function reset() {
    attempts.clear();
    cooldowns.clear();
    ipDevices.clear();
    botBlocks.clear();
    fingerprintIds.clear();
    events.length = 0;
  }

  function onEvent(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  return { evaluate, recordBooking, reset, onEvent, recentEvents: () => events.slice(), config };
}

module.exports = { createDetector, DEFAULT_CONFIG, AUTOMATION_UA };
