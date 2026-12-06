'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { assess, recordBooking, resetDetection } = require('./assess');

const WIFI = '10.0.0.5';
const T = 1_000_000;

test('20 named fans on one Wi-Fi within 20s are all allowed', () => {
  resetDetection();
  for (let i = 0; i < 20; i++) {
    assert.equal(assess(WIFI, `fan-${i}`, T + i * 1000).decision, 'allow');
    recordBooking(`fan-${i}`, T + i * 1000);
  }
});

test('the same fan is cooled down right after a booking, with a reason', () => {
  resetDetection();
  assert.equal(assess(WIFI, 'fan-1', T).decision, 'allow');
  recordBooking('fan-1', T);
  const r = assess(WIFI, 'fan-1', T + 1000);
  assert.equal(r.decision, 'cooldown');
  assert.match(r.reasons[0], /after a successful booking/);
  assert.equal(assess(WIFI, 'fan-2', T + 1000).decision, 'allow');
});

test('rapid retries from one id get a cooldown even without a booking', () => {
  resetDetection();
  for (let i = 0; i < 3; i++) assess(WIFI, 'bot-1', T + i * 100);
  const r = assess(WIFI, 'bot-1', T + 300);
  assert.equal(r.decision, 'cooldown');
  assert.match(r.reasons[0], /4 booking attempts/);
});

test('return shape matches backend/detection.js', () => {
  resetDetection();
  assert.deepEqual(Object.keys(assess(WIFI, 'fan-1', T)).sort(), ['decision', 'reasons']);
});
