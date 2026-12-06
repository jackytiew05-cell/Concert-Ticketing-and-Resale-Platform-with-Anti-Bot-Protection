// TicketGuard synthetic end-to-end cases (Justin, branch test/demo)
// Zero dependencies. Needs Node 18+ (built-in fetch).
// Usage: BASE_URL=http://localhost:3000 node tests/demo/synthetic.mjs
//
// ASSUMPTIONS until Jacky publishes the README (change ONLY the adapter below):
//   - POST /book body: { "user_id": "<string>" }
//   - Client IP is simulated with the X-Forwarded-For header
//   - Test-only reset: POST /reset restores 5 tickets and clears detection history
//     (if Jacky prefers, set RESET_CMD to restart the server instead)

import { writeFileSync } from "node:fs";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const SPACING_MS = Number(process.env.SPACING_MS || 1500); // "human" pace between bookings
const STARTING_STOCK = 5;

// ---------- adapter: the only part that depends on Jacky's final contract ----------
async function book(userId, ip) {
  const res = await fetch(`${BASE}/book`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": ip },
    body: JSON.stringify({ user_id: userId }),
  });
  let body = {};
  try { body = await res.json(); } catch { /* leave empty */ }
  return { http: res.status, ...body };
}
async function getEvent() {
  return (await fetch(`${BASE}/event`)).json();
}
async function reset() {
  const r = await fetch(`${BASE}/reset`, { method: "POST" });
  if (!r.ok) throw new Error(`POST /reset failed (${r.status}). Ask Jacky for a test reset hook.`);
}
// -----------------------------------------------------------------------------------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (label, ok, detail = "") => ({ label, ok: !!ok, detail });

const cases = [
  {
    name: "1. Normal booking",
    expected: "One fan books at a normal pace: status=booked, remaining 5 -> 4, no cooldown.",
    run: async () => {
      const r = await book("fan_alice", "10.0.0.1");
      return {
        actual: `status=${r.status}, remaining=${r.remaining}`,
        checks: [
          check("status is booked", r.status === "booked"),
          check("remaining is 4", r.remaining === STARTING_STOCK - 1),
        ],
      };
    },
  },
  {
    name: "2. Shared Wi-Fi",
    expected: "3 different users, same IP, normal pace: all booked, NO cooldown, remaining 5 -> 2.",
    run: async () => {
      const out = [];
      for (const u of ["wifi_user_1", "wifi_user_2", "wifi_user_3"]) {
        out.push(await book(u, "192.168.1.50"));
        await sleep(SPACING_MS);
      }
      const last = out[out.length - 1];
      return {
        actual: out.map((r) => r.status).join(", ") + `; remaining=${last.remaining}`,
        checks: [
          check("all three booked", out.every((r) => r.status === "booked")),
          check("no cooldown from shared IP alone", out.every((r) => r.status !== "cooldown")),
          check("remaining is 2", last.remaining === STARTING_STOCK - 3),
        ],
      };
    },
  },
  {
    name: "3. Suspicious repeats",
    expected:
      "One account hammers /book 8 times with no delay: later attempts get cooldown with a reason, and stock does NOT change on cooldown.",
    run: async () => {
      const out = [];
      for (let i = 0; i < 8; i++) out.push(await book("bot_mallory", "203.0.113.7"));
      const cooled = out.filter((r) => r.status === "cooldown");
      const booked = out.filter((r) => r.status === "booked");
      const stockAfter = (await getEvent()).remaining;
      return {
        actual:
          out.map((r) => r.status).join(", ") +
          `; remaining=${stockAfter}; sample reason=${JSON.stringify(cooled[0]?.reasons ?? [])}`,
        checks: [
          check("at least one cooldown triggered", cooled.length >= 1),
          check("cooldown includes a non-empty reason", cooled.length > 0 && cooled.every((r) => r.reasons?.length > 0)),
          check("stock only dropped for booked attempts", stockAfter === STARTING_STOCK - booked.length,
            `booked=${booked.length}, remaining=${stockAfter}`),
          check("bot did not take more than 2 tickets", booked.length <= 2, `booked=${booked.length}`),
        ],
      };
    },
  },
  {
    name: "4. Sold out",
    expected: "5 different users (different IPs, normal pace) buy all 5; the 6th gets sold_out, remaining stays 0, never negative.",
    run: async () => {
      const out = [];
      for (let i = 1; i <= 5; i++) {
        out.push(await book(`buyer_${i}`, `198.51.100.${i}`));
        await sleep(SPACING_MS);
      }
      const extra = await book("late_fan", "198.51.100.99");
      return {
        actual: `first 5: ${out.map((r) => r.status).join(", ")}; 6th: ${extra.status}, remaining=${extra.remaining}`,
        checks: [
          check("first 5 all booked", out.every((r) => r.status === "booked")),
          check("6th is sold_out", extra.status === "sold_out"),
          check("remaining is exactly 0", extra.remaining === 0),
        ],
      };
    },
  },
];

const rows = [];
let failed = 0;
console.log(`TicketGuard synthetic cases against ${BASE}\n`);

for (const c of cases) {
  let result;
  try {
    await reset();
    result = await c.run();
  } catch (e) {
    result = { actual: `ERROR: ${e.message}`, checks: [check("ran without error", false, e.message)] };
  }
  const pass = result.checks.every((k) => k.ok);
  if (!pass) failed++;
  console.log(`${pass ? "PASS" : "FAIL"}  ${c.name}`);
  console.log(`      expected: ${c.expected}`);
  console.log(`      actual:   ${result.actual}`);
  for (const k of result.checks) console.log(`        [${k.ok ? "x" : " "}] ${k.label}${k.detail ? " (" + k.detail + ")" : ""}`);
  console.log();
  rows.push({ c, result, pass });
}

const md = [
  "# TicketGuard: expected vs actual",
  "",
  `Run: ${new Date().toISOString()} against ${BASE}`,
  "",
  "| Case | Expected | Actual | Result |",
  "|---|---|---|---|",
  ...rows.map(({ c, result, pass }) => `| ${c.name} | ${c.expected} | ${result.actual.replace(/\|/g, "/")} | ${pass ? "PASS" : "FAIL"} |`),
  "",
  `**${rows.length - failed}/${rows.length} passed.**`,
  "",
].join("\n");
writeFileSync(new URL("./RESULTS.md", import.meta.url), md);
console.log(`Wrote tests/demo/RESULTS.md. ${rows.length - failed}/${rows.length} passed.`);
process.exit(failed ? 1 : 0);
