'use strict';

// Drop-in adapter with the same exports as backend/detection.js, so the
// backend can switch to detection/detector.js by changing one require().
// Shared Wi-Fi (one IP, many users) never triggers a cooldown on its own.

const { createDetector } = require('./detector');

let detector = createDetector();

function toRequest(ip, userId, nowMs) {
  // userId identifies the fan. Without one, fall back to the IP.
  return userId ? { sessionId: userId, ip, timestamp: nowMs } : { ip, timestamp: nowMs };
}

function assess(ip, userId, nowMs = Date.now()) {
  const { decision, reasons } = detector.evaluate(toRequest(ip, userId, nowMs));
  return { decision, reasons };
}

function recordBooking(userId, nowMs = Date.now()) {
  if (userId) detector.recordBooking(toRequest(undefined, userId, nowMs));
}

function resetDetection() {
  detector = createDetector();
}

module.exports = { assess, recordBooking, resetDetection };
