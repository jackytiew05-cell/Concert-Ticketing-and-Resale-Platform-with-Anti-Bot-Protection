'use strict';

// Drop-in adapter with the same exports as backend/detection.js, so the
// backend can switch to detection/detector.js by changing one require().
// Shared Wi-Fi (one IP, many users) never triggers a cooldown on its own.
//
// Optional 4th argument: the request headers. With them the detector can
// recognise bots (automation user agents, spoofed browsers, id rotation).
// Set TG_MONITOR=1 to open the live detection monitor on port 4174.

const { createDetector } = require('./detector');

let detector = createDetector();
let monitor = null;

function toRequest(ip, userId, nowMs, headers) {
  const req = { ip, timestamp: nowMs, headers };
  if (userId) req.sessionId = userId; // userId identifies the fan; else IP + browser
  return req;
}

function assess(ip, userId, nowMs = Date.now(), headers = undefined) {
  const { decision, reasons } = detector.evaluate(toRequest(ip, userId, nowMs ?? Date.now(), headers));
  return { decision, reasons };
}

function recordBooking(userId, nowMs = Date.now()) {
  if (userId) detector.recordBooking(toRequest(undefined, userId, nowMs));
}

function resetDetection() {
  detector.reset();
}

function getDetector() {
  return detector;
}

if (process.env.TG_MONITOR === '1') {
  monitor = require('./monitor').startMonitor(detector, { port: Number(process.env.TG_MONITOR_PORT) || 4174 });
}

module.exports = { assess, recordBooking, resetDetection, getDetector };
