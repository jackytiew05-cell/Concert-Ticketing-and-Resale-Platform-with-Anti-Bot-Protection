#!/usr/bin/env node
'use strict';

// TicketGuard bot simulator. Plays a short attack against the running backend:
// real fans on one shared Wi-Fi, then two bots, then another fan mid-attack.
// Everything comes from this one machine, so every request shares one IP.
//
//   node detection/bot-sim.js [http://127.0.0.1:3001]
//
// Watch http://127.0.0.1:4174 (backend started with TG_MONITOR=1) while it runs.

const http = require('node:http');

const BASE = new URL(process.argv[2] || 'http://127.0.0.1:3001');

const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const BROWSER_HEADERS = {
  'User-Agent': CHROME_UA,
  'Accept-Language': 'en-MY,en;q=0.9',
  'Sec-Fetch-Mode': 'cors',
  Origin: 'http://127.0.0.1:4173',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function request(method, path, headers = {}, body) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : JSON.stringify(body);
    const req = http.request(
      {
        hostname: BASE.hostname,
        port: BASE.port,
        path,
        method,
        // No default headers: each actor sends exactly what it chooses.
        headers: { ...headers, ...(data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}) },
      },
      (res) => {
        let raw = '';
        res.on('data', (c) => (raw += c));
        res.on('end', () => {
          try { resolve({ code: res.statusCode, body: JSON.parse(raw) }); }
          catch { resolve({ code: res.statusCode, body: raw }); }
        });
      }
    );
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

const book = (userId, headers) => request('POST', '/book', headers, { userId });

const tally = { booked: 0, cooldown: 0, sold_out: 0, botTickets: 0 };
function show(who, r) {
  const s = r.body && r.body.status;
  if (s in tally) tally[s]++;
  if (s === 'booked' && who.startsWith('bot')) tally.botTickets++;
  const icon = s === 'booked' ? '✔' : s === 'cooldown' ? '✖' : '–';
  const why = r.body && r.body.reasons && r.body.reasons.length ? `  (${r.body.reasons[0]})` : '';
  console.log(`  ${icon} ${who.padEnd(14)} ${String(s).padEnd(9)} remaining ${r.body && r.body.remaining}${why}`);
}

function header(text) {
  console.log(`\n▶ ${text}`);
}

async function main() {
  const event = await request('GET', '/event', BROWSER_HEADERS).catch(() => null);
  if (!event || event.code !== 200) {
    console.error(`Backend not reachable at ${BASE.origin}. Start it first.`);
    process.exit(1);
  }
  console.log(`TicketGuard attack simulation against ${BASE.origin}`);
  console.log(`Event "${event.body.name}", ${event.body.remaining} tickets left.`);

  header('Two real fans book from the same Wi-Fi (same IP, real browsers)');
  for (const fan of ['alice', 'bob']) {
    show(fan, await book(fan, BROWSER_HEADERS));
    await sleep(1200);
  }

  header('Bot 1: a Python script hammers /book with a new fake account each time');
  for (let i = 1; i <= 15; i++) {
    show(`bot-py-${i}`, await book(`bot-py-${i}`, { 'User-Agent': 'python-requests/2.31.0', Accept: '*/*' }));
    await sleep(40);
  }

  header('Bot 2: a script pretending to be Chrome (copied user agent, nothing else)');
  for (let i = 1; i <= 15; i++) {
    show(`bot-fake-${i}`, await book(`bot-fake-${i}`, { 'User-Agent': CHROME_UA }));
    await sleep(40);
  }

  header('Another real fan on the same Wi-Fi books during the attack');
  show('chen', await book('chen', BROWSER_HEADERS));

  const after = await request('GET', '/event', BROWSER_HEADERS);
  console.log(
    `\nDone. Booked ${tally.booked}, blocked ${tally.cooldown}, sold out ${tally.sold_out}. ` +
      `${after.body.remaining} tickets left. ` +
      (tally.botTickets ? `Bots got ${tally.botTickets} ticket(s).` : 'Every ticket went to a fan, none to a bot.')
  );
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
