'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createDetector } = require('./detector');

const SHARED_IP = '10.0.0.5';

function fakeClock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

test('a normal fan booking once is allowed', () => {
  const d = createDetector();
  const r = d.evaluate({ ip: '1.2.3.4', deviceId: 'fan-1' });
  assert.equal(r.decision, 'allow');
  assert.deepEqual(r.reasons, []);
});

test('shared Wi-Fi alone does not trigger a cooldown', () => {
  const clock = fakeClock();
  const d = createDetector({ now: clock.now });
  // 20 different fans on one venue Wi-Fi, all booking within one second.
  for (let i = 0; i < 20; i++) {
    const r = d.evaluate({ ip: SHARED_IP, deviceId: `fan-${i}` });
    assert.equal(r.decision, 'allow', `fan-${i} should be allowed`);
    clock.advance(50);
  }
  const last = d.evaluate({ ip: SHARED_IP, deviceId: 'fan-late' });
  assert.equal(last.decision, 'allow');
  assert.equal(last.sharedNetwork, true);
});

test('rapid retries from one device get a cooldown with a reason', () => {
  const clock = fakeClock();
  const d = createDetector({ now: clock.now });
  for (let i = 0; i < 3; i++) {
    assert.equal(d.evaluate({ ip: SHARED_IP, deviceId: 'bot-1' }).decision, 'allow');
    clock.advance(200);
  }
  const r = d.evaluate({ ip: SHARED_IP, deviceId: 'bot-1' });
  assert.equal(r.decision, 'cooldown');
  assert.ok(r.retryAfterMs > 0);
  assert.match(r.reasons[0], /4 booking attempts from the same device\/session/);
});

test('a bot in cooldown does not affect other fans on the same Wi-Fi', () => {
  const clock = fakeClock();
  const d = createDetector({ now: clock.now });
  for (let i = 0; i < 5; i++) d.evaluate({ ip: SHARED_IP, deviceId: 'bot-1' });
  assert.equal(d.evaluate({ ip: SHARED_IP, deviceId: 'bot-1' }).decision, 'cooldown');
  assert.equal(d.evaluate({ ip: SHARED_IP, deviceId: 'fan-2' }).decision, 'allow');
});

test('cooldown holds until it expires, then the device can book again', () => {
  const clock = fakeClock();
  const d = createDetector({ now: clock.now });
  for (let i = 0; i < 4; i++) d.evaluate({ deviceId: 'bot-1' });

  clock.advance(15_000); // attempts have left the window, cooldown has not
  const during = d.evaluate({ deviceId: 'bot-1' });
  assert.equal(during.decision, 'cooldown');
  assert.match(during.reasons[0], /cooldown active/);

  clock.advance(20_000); // past the 30s cooldown
  assert.equal(d.evaluate({ deviceId: 'bot-1' }).decision, 'allow');
});

test('retrying during a cooldown does not extend it', () => {
  const clock = fakeClock();
  const d = createDetector({ now: clock.now });
  for (let i = 0; i < 4; i++) d.evaluate({ deviceId: 'bot-1' });
  const first = d.evaluate({ deviceId: 'bot-1' }).retryAfterMs;
  clock.advance(5_000);
  const second = d.evaluate({ deviceId: 'bot-1' }).retryAfterMs;
  assert.equal(second, first - 5_000);
});

test('session id is used when there is no device id', () => {
  const d = createDetector();
  for (let i = 0; i < 3; i++) d.evaluate({ ip: SHARED_IP, sessionId: 's-1' });
  assert.equal(d.evaluate({ ip: SHARED_IP, sessionId: 's-1' }).decision, 'cooldown');
  assert.equal(d.evaluate({ ip: SHARED_IP, sessionId: 's-2' }).decision, 'allow');
});

test('without device or session, different browsers on one IP are kept apart', () => {
  const d = createDetector();
  for (let i = 0; i < 4; i++) d.evaluate({ ip: SHARED_IP, userAgent: 'curl/8' });
  assert.equal(d.evaluate({ ip: SHARED_IP, userAgent: 'curl/8' }).decision, 'cooldown');
  assert.equal(d.evaluate({ ip: SHARED_IP, userAgent: 'Mozilla/5.0 Safari' }).decision, 'allow');
});

test('config can be overridden for the demo', () => {
  const d = createDetector({ config: { maxAttemptsPerWindow: 1 } });
  assert.equal(d.evaluate({ deviceId: 'x' }).decision, 'allow');
  assert.equal(d.evaluate({ deviceId: 'x' }).decision, 'cooldown');
});

// ── Bot signals ──────────────────────────────────────────────────────────────
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36';
const BROWSER = { 'user-agent': CHROME, 'accept-language': 'en', 'sec-fetch-mode': 'cors' };

test('a script user agent is blocked as a bot on the first request', () => {
  const d = createDetector();
  const r = d.evaluate({ ip: SHARED_IP, sessionId: 'b1', headers: { 'User-Agent': 'python-requests/2.31.0' } });
  assert.equal(r.decision, 'cooldown');
  assert.equal(r.bot, true);
  assert.match(r.reasons[0], /automation tool/);
});

test('a blocked bot stays blocked when it switches to a new id', () => {
  const d = createDetector();
  d.evaluate({ ip: SHARED_IP, sessionId: 'b1', headers: { 'user-agent': 'curl/8.4' } });
  const r = d.evaluate({ ip: SHARED_IP, sessionId: 'b2', headers: { 'user-agent': 'curl/8.4' } });
  assert.equal(r.bot, true);
  assert.match(r.reasons[0], /blocked as a bot/);
});

test('a copied browser user agent without browser headers is a bot', () => {
  const d = createDetector();
  const r = d.evaluate({ ip: SHARED_IP, sessionId: 'b1', headers: { 'user-agent': CHROME } });
  assert.equal(r.bot, true);
  assert.match(r.reasons[0], /missing headers/);
});

test('real fans on the same Wi-Fi are not blocked while a bot is', () => {
  const d = createDetector();
  for (let i = 0; i < 10; i++) d.evaluate({ ip: SHARED_IP, sessionId: `bot-${i}`, headers: { 'user-agent': 'python-requests/2' } });
  const fan = d.evaluate({ ip: SHARED_IP, sessionId: 'alice', headers: BROWSER });
  assert.equal(fan.decision, 'allow');
  assert.equal(fan.bot, false);
});

test('one browser cycling through ids at machine speed is refused', () => {
  const clock = fakeClock();
  const d = createDetector({ now: clock.now });
  const results = [];
  for (let i = 0; i < 6; i++) {
    results.push(d.evaluate({ ip: SHARED_IP, sessionId: `acct-${i}`, headers: BROWSER }).decision);
    clock.advance(100);
  }
  assert.deepEqual(results, ['allow', 'allow', 'allow', 'allow', 'cooldown', 'cooldown']);
});

test('fans with identical phones on one Wi-Fi a few seconds apart are allowed', () => {
  const clock = fakeClock();
  const d = createDetector({ now: clock.now });
  for (let i = 0; i < 10; i++) {
    assert.equal(d.evaluate({ ip: SHARED_IP, sessionId: `fan-${i}`, headers: BROWSER }).decision, 'allow');
    clock.advance(1_000);
  }
});

test('every attempt is reported to monitor listeners', () => {
  const d = createDetector();
  const seen = [];
  d.onEvent((e) => seen.push(e.label));
  d.evaluate({ ip: SHARED_IP, sessionId: 'alice', headers: BROWSER });
  d.evaluate({ ip: SHARED_IP, sessionId: 'b', headers: { 'user-agent': 'curl/8' } });
  assert.deepEqual(seen, ['fan', 'bot']);
  assert.equal(d.recentEvents().length, 2);
});
